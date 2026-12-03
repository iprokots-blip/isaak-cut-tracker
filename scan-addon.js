/* Lyse Scan — local, browser-side vision assistant. No image uploads to a server. */
(() => {
  const css = `
  .scan-shell{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
  .scan-drop{border:2px dashed #cbd5e1;border-radius:14px;padding:22px 14px;text-align:center;background:#f8fafc;cursor:pointer}
  .scan-drop.drag{border-color:#475f91;background:#eef2ff}
  .scan-preview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:9px;margin-top:12px}
  .scan-preview{position:relative;border:1px solid #dfe5ef;border-radius:12px;overflow:hidden;background:#f8fafc}
  .scan-preview img{width:100%;height:112px;object-fit:cover;display:block}
  .scan-preview button{position:absolute;top:5px;right:5px;border:0;border-radius:8px;background:#0b1630;color:white;padding:5px 8px}
  .scan-output{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
  .scan-textarea{min-height:130px;resize:vertical}
  .scan-status{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .scan-spinner{width:15px;height:15px;border:2px solid #dbe3ef;border-top-color:#0b1630;border-radius:50%;animation:scanSpin .8s linear infinite}
  @keyframes scanSpin{to{transform:rotate(360deg)}}
  @media(min-width:760px){.scan-shell{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
  `;
  const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
  function install(){
    if(!document.querySelector('.tabs')||document.getElementById('scanPage'))return;
    const tabs=document.querySelector('.tabs');
    const foodsTab=tabs.querySelector('[data-p="foods"]');
    const tab=document.createElement('button');tab.type='button';tab.dataset.p='scan';tab.textContent='Scan';
    foodsTab.insertAdjacentElement('afterend',tab);
    const page=document.createElement('section');page.id='scanPage';page.className='page';
    page.innerHTML=`
      <div class="card">
        <div class="section-title"><div><h3 style="margin:0 0 4px">Lyse Scan</h3><div class="muted">Private, on-device image understanding. Your images stay on this device.</div></div><span class="pill">Local AI</span></div>
        <div class="notice" style="margin-top:12px">The vision model runs in your browser. It downloads once and is cached by your browser. No API key, subscription, scan quota or image upload is used. First load needs internet; ongoing speed depends on your device.</div>
      </div>
      <div class="scan-shell">
        <div class="card">
          <h3>1. Add images</h3>
          <input id="scanFiles" class="hidden" type="file" accept="image/*" multiple>
          <div id="scanDrop" class="scan-drop" role="button" tabindex="0"><div style="font-size:28px">＋</div><b>Choose or drop images here</b><div class="muted" style="margin-top:5px">Select as many images as you want. No app-imposed image count.</div></div>
          <div id="scanPreviews" class="scan-preview-grid"></div>
          <div class="row between" style="margin-top:12px"><span id="scanCount" class="muted">No images selected</span><button id="scanClear" class="btn alt" type="button">Clear images</button></div>
        </div>
        <div class="card">
          <h3>2. What should Lyse look for?</h3>
          <label for="scanPrompt">Description / instructions</label>
          <textarea id="scanPrompt" class="input scan-textarea" placeholder="Describe what you want analysed. For food: identify each visible item, estimate portions, and explain any uncertainty. You can write as much as you need."></textarea>
          <div class="muted">No character limit is imposed by Lyse. Very long prompts may be slower or be truncated internally by the model.</div>
          <button id="scanAnalyse" class="btn" type="button" style="margin-top:12px;width:100%">Analyse images locally</button>
          <div id="scanStatus" class="scan-status muted" style="margin-top:12px" aria-live="polite">AI model not loaded yet.</div>
        </div>
      </div>
      <div id="scanResults" class="card hidden"><div class="section-title"><h3 style="margin:0">Analysis</h3><button id="scanCopy" class="btn alt" type="button">Copy result</button></div><div id="scanResultText" class="scan-output" style="margin-top:12px"></div></div>
    `;
    document.querySelector('.wrap').appendChild(page);
    let files=[],modelPromise=null,captioner=null;
    const el=id=>document.getElementById(id);
    function status(t,busy=false){el('scanStatus').innerHTML=(busy?'<span class="scan-spinner"></span>':'')+t}
    function previews(){el('scanPreviews').innerHTML='';files.forEach((f,i)=>{const u=URL.createObjectURL(f),card=document.createElement('div');card.className='scan-preview';card.innerHTML='<img alt=""><button type="button" aria-label="Remove image">×</button>';card.querySelector('img').src=u;card.querySelector('button').onclick=()=>{files.splice(i,1);previews()};el('scanPreviews').appendChild(card)});el('scanCount').textContent=files.length?files.length+' image'+(files.length===1?'':'s')+' selected':'No images selected'}
    function addFiles(list){for(const f of list){if(f.type&&f.type.startsWith('image/'))files.push(f)}previews()}
    const input=el('scanFiles'),drop=el('scanDrop');
    drop.onclick=()=>input.click();drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}};
    input.onchange=()=>{addFiles(input.files);input.value=''};
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)};
    el('scanClear').onclick=()=>{files=[];previews();el('scanResults').classList.add('hidden')};
    async function getModel(){
      if(modelPromise)return modelPromise;
      modelPromise=(async()=>{
        status('Downloading the local vision model. This is a one-time browser cache download…',true);
        const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');
        env.allowLocalModels=false;env.useBrowserCache=true;
        captioner=await pipeline('image-text-to-text','HuggingFaceTB/SmolVLM-256M-Instruct',{dtype:'q4',device:'webgpu'});
        return captioner;
      })().catch(async first=>{
        console.warn('WebGPU model load failed; retrying on WASM',first);
        modelPromise=(async()=>{
          const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');
          env.allowLocalModels=false;env.useBrowserCache=true;
          captioner=await pipeline('image-text-to-text','HuggingFaceTB/SmolVLM-256M-Instruct',{dtype:'q4',device:'wasm'});
          return captioner;
        })();
        return modelPromise;
      });
      return modelPromise;
    }
    async function analyseOne(f,prompt){
      const url=URL.createObjectURL(f);
      try{
        const output=await captioner([{role:'user',content:[{type:'image',url:url},{type:'text',text:prompt||'Describe the image in detail. If it contains food, identify visible foods and estimate portions cautiously.'}]}],{max_new_tokens:420});
        const raw=output?.[0]?.generated_text??output?.generated_text??output;
        if(typeof raw==='string')return raw;
        if(Array.isArray(raw)){const last=[...raw].reverse().find(x=>x?.role==='assistant')||raw[raw.length-1];if(typeof last==='string')return last;if(typeof last?.content==='string')return last.content;if(Array.isArray(last?.content))return last.content.map(x=>x.text||'').filter(Boolean).join('\\n')||JSON.stringify(last); }
        if(raw&&typeof raw==='object'&&typeof raw.content==='string')return raw.content;
        return JSON.stringify(raw);
      }finally{URL.revokeObjectURL(url)}
    }
    el('scanAnalyse').onclick=async()=>{
      if(!files.length){status('Add at least one image first.');return}
      const btn=el('scanAnalyse'),prompt=el('scanPrompt').value.trim();btn.disabled=true;btn.textContent='Analysing…';el('scanResults').classList.remove('hidden');el('scanResultText').textContent='';
      try{
        await getModel();
        let results=[];
        for(let i=0;i<files.length;i++){
          status('Analysing image '+(i+1)+' of '+files.length+'…',true);
          results.push('IMAGE '+(i+1)+' — '+files[i].name+'\n'+await analyseOne(files[i],prompt));
        }
        el('scanResultText').textContent=results.join('\n\n────────────────────\n\n');
        status('Finished. All processing was performed locally in this browser.');
      }catch(e){console.error(e);status('Could not load or run the local model: '+(e.message||e)+'. Try a current Chrome/Edge browser with WebGPU enabled, or reload and retry.')}
      finally{btn.disabled=false;btn.textContent='Analyse images locally'}
    };
    el('scanCopy').onclick=()=>navigator.clipboard?.writeText(el('scanResultText').textContent).then(()=>status('Copied analysis to clipboard.')).catch(()=>status('Clipboard access was blocked by this browser.'));
    tab.onclick=()=>{tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===tab));document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));page.classList.add('on')};
    // Keep existing navigation behaviour intact for all original tabs.
    tabs.querySelectorAll('button:not([data-p="scan"])').forEach(b=>{const old=b.onclick;b.onclick=()=>{if(old)old.call(b);else{tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));const target=document.getElementById(b.dataset.p==='foods'?'foodsPage':b.dataset.p);target?.classList.add('on');if(b.dataset.p==='progress')setTimeout(()=>window.charts?.(),50)}}});
    previews();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();