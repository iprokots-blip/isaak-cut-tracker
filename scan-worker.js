import { AutoProcessor, AutoModelForVision2Seq, RawImage } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1";

const MODEL_ID = "HuggingFaceTB/SmolVLM-256M-Instruct";
let processor = null;
let model = null;
let loading = null;

const hiddenFoodInstructions = `You are Lyse, a careful food-photo nutrition estimation assistant. Inspect the provided image and the user's description. Return ONLY valid JSON, with no markdown or commentary, in this exact shape:
{"ingredients":[{"name":"food name","serving":"estimated edible portion with units","calories":123,"protein":12.3,"carbs":4.5,"fat":6.7,"notes":"brief uncertainty or visual evidence"}]}
List every distinct visible food component separately. Never combine the entire meal into one entry and never return only meal totals. Separate meat, starch, vegetables, sauces, dairy, oils, toppings and sides when they are individually visible or clearly described. Estimate edible portion, not plate or bone weight. Do not invent hidden ingredients. Use realistic approximate macros and numeric values. If a component cannot be identified, describe it cautiously and state uncertainty in notes. If no food is visible, return {"ingredients":[]}. Do not claim exactness; these are estimates.`;

function send(type, extra={}) { self.postMessage({type, ...extra}); }
function progress(info) {
  if (!info || !["initiate","download","progress","done","ready"].includes(info.status)) return;
  send("progress", {status:info.status, name:info.name || "", progress:info.progress});
}

async function ensureModel() {
  if (model && processor) return;
  if (loading) return loading;
  loading = (async () => {
    if (!self.navigator?.gpu) throw new Error("WebGPU is not available in this browser. Use the latest Chrome or Edge with hardware acceleration enabled.");
    send("status", {message:"Loading the local food vision model…"});
    processor = await AutoProcessor.from_pretrained(MODEL_ID, {progress_callback:progress});
    send("status", {message:"Preparing the on-device model (one-time download)…"});
    model = await AutoModelForVision2Seq.from_pretrained(MODEL_ID, {
      dtype:"q4",
      device:"webgpu",
      progress_callback:progress
    });
    send("ready", {message:"Local AI ready"});
  })().catch(error => { processor=null; model=null; throw error; }).finally(() => { loading=null; });
  return loading;
}

self.onmessage = async event => {
  const {type, file, prompt, index, total} = event.data || {};
  if (type !== "analyse") return;
  let objectUrl = null;
  try {
    await ensureModel();
    send("status", {message:`Analysing image ${index} of ${total}…`});
    // Downscale large phone photos before vision preprocessing to reduce GPU memory spikes.
    const bitmap = await createImageBitmap(file);
    const maxEdge = 320;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", {alpha:false});
    if (!context) throw new Error("Could not prepare the image on this device.");
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const resizedBlob = await canvas.convertToBlob({type:"image/jpeg", quality:0.72});
    objectUrl = URL.createObjectURL(resizedBlob);
    const image = await RawImage.fromURL(objectUrl);
    const userText = String(prompt || "").trim();
    const fullPrompt = hiddenFoodInstructions + "\n\nUser's description: " +
      (userText || "Estimate the separate visible food components and their portions.");
    const messages = [{
      role:"user",
      content:[{type:"image"},{type:"text",text:fullPrompt}]
    }];
    const textInput = processor.apply_chat_template(messages, {
      tokenize:false,
      add_generation_prompt:true
    });
    const inputs = await processor(textInput, [image], {return_tensors:"pt"});
    const output = await model.generate({
      ...inputs,
      max_new_tokens:160,
      do_sample:false
    });
    const inputLen = inputs.input_ids.dims[1];
    const newTokens = output.slice(null,[inputLen,null]);
    const [decoded] = await processor.batch_decode(newTokens,{skip_special_tokens:true});
    const resultText = String(decoded || "").trim();
    send("result", {index, text:resultText || '{"ingredients":[]}'});
    // Release per-image tensors immediately; retaining GPU buffers can crash mobile tabs.
    for (const value of Object.values(inputs || {})) { try { value?.dispose?.(); } catch {} }
    try { output?.dispose?.(); } catch {}
    try { newTokens?.dispose?.(); } catch {}
    try { image?.dispose?.(); } catch {}
  } catch (error) {
    send("error", {index, message:error?.message || String(error)});
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
};
