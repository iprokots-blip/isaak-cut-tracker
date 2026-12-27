/* Lyse Scan — on-device suggestions and optional hosted analysis. */
(() => {
  const API_URL = "https://jlmqnvyznyaoapjkyjmj.supabase.co/functions/v1/lyse-scan";
  const SUPABASE_KEY = "sb_publishable_gKNmo1rAdNZfg_BWGCehxQ_qfaoD3nj";
  const BATCH_SIZE = 4;
  const css = `
  .scan-shell{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
  .scan-drop{border:2px dashed #cbd5e1;border-radius:14px;padding:22px 14px;text-align:center;background:#f8fafc;cursor:pointer}
  .scan-drop.drag{border-color:#475f91;background:#eef2ff}
  .scan-preview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:9px;margin-top:12px}
  .scan-preview{position:relative;border:1px solid #dfe5ef;border-radius:12px;overflow:hidden;background:#f8fafc}
  .scan-preview img{width:100%;height:112px;object-fit:cover;display:block}
  .scan-preview button{position:absolute;top:5px;right:5px;border:0;border-radius:8px;background:#0b1630;color:white;padding:5px 8px}
  .scan-output{display:none!important;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}#scanCopy{display:none!important}
  .scan-textarea{min-height:130px;resize:vertical}
  .scan-status{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .scan-spinner{width:15px;height:15px;border:2px solid #dbe3ef;border-top-color:#0b1630;border-radius:50%;animation:scanSpin .8s linear infinite}
  .scan-progress{height:6px;background:#e8edf5;border-radius:99px;overflow:hidden;margin-top:8px}
  .scan-progress>i{display:block;height:100%;width:0;background:#475f91;transition:width .2s}
  .scan-quota{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
  .scan-quota strong{font-size:14px;color:#0b1630}
  @keyframes scanSpin{to{transform:rotate(360deg)}}
  @media(min-width:760px){.scan-shell{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
  `;
  const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);

  function install(){
    if(!document.querySelector('.tabs')||document.getElementById('scanPage'))return;
    const tabs=document.querySelector('.tabs');
    const foodsTab=tabs.querySelector('[data-p="foods"]');
    if(!foodsTab)return;
    let tab=tabs.querySelector('[data-p="scan"]');
    if(!tab){tab=document.createElement('button');tab.type='button';tab.dataset.p='scan';tab.textContent='Scan';foodsTab.insertAdjacentElement('afterend',tab);}

    const page=document.createElement('section');page.id='scanPage';page.className='page';
    page.innerHTML=`
      <div class="card">
        <div class="section-title"><div><h3 style="margin:0 0 4px">Lyse Scan</h3><div class="muted">Hosted AI food estimates · works on iPhone, Android and desktop</div></div><span class="pill">Free AI</span></div>
        <div class="notice" style="margin-top:12px">No model download or special graphics support needed. Photos and notes go to Google Gemini when configured, otherwise to OpenRouter and its free providers. Free services may use submissions to improve their models. Keep faces and personal details out of photos. Lyse does not add photos to your food diary.</div>
        <div id="scanQuota" class="notice scan-quota"><span>Checking today's free AI allowance…</span></div>
      </div>
      <div class="scan-shell">
        <div class="card">
          <h3>1. Add images</h3>
          <input id="scanFiles" class="hidden" type="file" accept="image/*" multiple>
          <div id="scanDrop" class="scan-drop" role="button" tabindex="0"><div style="font-size:28px">＋</div><b>Choose or drop images here</b><div class="muted" style="margin-top:5px">Select as many images as you need. Lyse processes them in batches.</div></div>
          <div id="scanPreviews" class="scan-preview-grid"></div>
          <div class="row between" style="margin-top:12px"><span id="scanCount" class="muted">No images selected</span><button id="scanClear" class="btn alt" type="button">Clear images</button></div>
        </div>
        <div class="card">
          <h3>2. Description</h3>
          <label for="scanPrompt">Meal notes (optional)</label>
          <textarea id="scanPrompt" class="input scan-textarea" placeholder="E.g. homemade air-fried potatoes, one whole egg, mixed vegetables and lamb. The two large pieces are mostly bone."></textarea>
          <button id="scanCancel" class="btn alt hidden" type="button" style="margin-top:8px;width:100%">Cancel analysis</button><button id="scanAnalyse" class="btn" type="button" style="margin-top:12px;width:100%">Analyse with cloud AI</button>
          <div id="scanStatus" class="scan-status muted" style="margin-top:12px" aria-live="polite">Ready when you are.</div>
          <div id="scanProgress" class="scan-progress hidden"><i></i></div>
        </div>
      </div>
      <div id="scanResults" class="card hidden"><div class="section-title"><h3 style="margin:0">Ingredient breakdown</h3><button id="scanCopy" class="btn alt" type="button">Copy result</button></div><div id="scanResultText" class="scan-output" style="margin-top:12px"></div></div>
    `;
    document.querySelector('.wrap').appendChild(page);

    let files=[],busy=false,activeController=null,runNumber=0,quotaTimer=null,resetAt=null,quotaRemaining=null,previewUrls=[];
    const el=id=>document.getElementById(id);

    el('scanPrompt').insertAdjacentHTML('afterend','<div style="display:grid;gap:9px;margin:10px 0"><button type="button" class="btn" id="phoneScan">Identify first photo on device</button><div class="muted" id="phoneMsg" role="status">Best for single foods. First use downloads a model. Check portions below.</div><input class="input" type="search" placeholder="Search foods or type a name" aria-label="Search foods" id="phoneQuery"><select class="input" id="phoneFood" aria-label="Choose a food"></select><label>Servings <input class="input" id="phoneQty" type="number" min="0.01" step="any" value="1"></label><button class="btn alt" type="button" id="phoneAdd">Add to review</button></div>');
    const basics=[
      ['Banana',105,1.3,27,.4],['Apple',95,.5,25,.3],['Orange',62,1.2,15,.2],['Strawberries',32,.7,7.7,.3,'100 g'],['Pineapple',50,.5,13,.1,'100 g'],['Pizza',266,11,33,10,'100 g'],['Cheeseburger',300,15,33,12],['Hot dog',290,10,23,18],['Broccoli',35,2.4,7,.4,'100 g'],['Rice cooked',130,2.7,28,.3,'100 g'],['Chicken breast cooked',165,31,0,3.6,'100 g'],['Egg',72,6.3,.4,4.8],['Pasta cooked',158,5.8,31,.9,'100 g'],['Potato boiled',87,1.9,20,.1,'100 g'],['Bread',80,3,15,1,'1 slice'],['Salmon cooked',206,22,0,12,'100 g'],['Spaghetti cooked',158,5.8,31,.9,'100 g'],['Ice cream',207,3.5,24,11,'100 g'],['Bagel',270,10,53,1.5],['Cucumber',15,.7,3.6,.1,'100 g'],['Mushrooms',22,3.1,3.3,.3,'100 g']
    ].map(([name,calories,protein,carbs,fat,serving='1 medium'])=>({name,calories,protein,carbs,fat,serving,notes:'Generic estimate. Check serving size.'}));
    const query=el('phoneQuery'),pick=el('phoneFood'),msg=el('phoneMsg');
    let options=[],modelPromise;
    function lookup(){
      const q=query.value.trim().toLowerCase();
      const saved=typeof state!=='undefined'&&Array.isArray(state?.foods)?state.foods:[];
      options=basics.concat(saved).filter(f=>f?.name&&String(f.name).toLowerCase().includes(q));
      pick.replaceChildren(...options.map((f,i)=>new Option(f.name+' · '+f.serving+' · '+f.calories+' kcal',i)));
      if(!options.length)pick.add(new Option('No match — try a shorter name',''));
      el('phoneAdd').disabled=!options.length;
    }
    query.oninput=lookup;
    el('phoneAdd').onclick=()=>{
      if(busy)return status('Cancel cloud analysis first.');
      const f=options[pick.value],qty=Number(el('phoneQty').value);
      if(!f||!(qty>0&&qty<=100))return status('Choose a food and enter 0.01–100 servings.');
      const item={name:f.name,serving:qty+' × '+f.serving,notes:f.notes||'From your food library'};
      for(const k of ['calories','protein','carbs','fat']){
        item[k]=Math.round(Number(f[k])*qty*10)/10;
        if(!Number.isFinite(item[k])||item[k]<0)return status('Missing macros. Choose another entry.');
      }
      const raw=el('scanResultText');
      let previous=[];
      try{previous=JSON.parse(raw.textContent).ingredients||[]}catch{}
      const rows=Array.from(document.querySelectorAll('#scanMacroTable article[data-item]'));
      if(rows.length&&previous.length){
        if(el('scanLogMeal')?.disabled)return status('Clear the previous review first or correct any invalid values.');
        previous=rows.filter(r=>r.querySelector('[data-remove]')?.textContent!=='Restore ingredient').map(r=>{
          const v={...previous[Number(r.dataset.item)]};
          r.querySelectorAll('input[data-macro]').forEach(i=>v[i.dataset.macro]=Number(i.value));
          return v;
        });
      }
      raw.textContent=JSON.stringify({ingredients:[...previous,item]});
      el('scanResults').classList.remove('hidden');
      raw.dispatchEvent(new Event('scan-finished'));
      status('Added for review below. Add all foods before editing macros or logging.');
      el('phoneQty').value='1';
    };
    function script(src){return new Promise((ok,fail)=>{
      const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/'+src;s.onload=ok;s.onerror=fail;document.head.append(s);
    })}
    async function loadPhone(){
      if(!window.tf)await script('@tensorflow/tfjs@4.22.0/dist/tf.min.js');
      if(!window.mobilenet)await script('@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js');
      return window.mobilenet.load({version:2,alpha:1});
    }

    el('phoneScan').onclick=async()=>{
      const photo=files[0];
      if(!photo){msg.textContent='Choose a photo above first.';return}
      el('phoneScan').disabled=true;
      msg.textContent='Loading the model on this device… You can still search below.';
      let timer;
      try{
        const image=new Image();image.src=await prepareImage(photo);await image.decode();
        modelPromise ||= loadPhone();
        const labels=await Promise.race([modelPromise.then(m=>m.classify(image,5)),new Promise((_,reject)=>{timer=setTimeout(reject,25000)})]);
        if(files[0]!==photo){msg.textContent='Photo changed. Try again.';return}
        const hit=labels.filter(x=>x.probability>=.075).map(x=>basics.find(f=>x.className.toLowerCase().split(', ').includes(f.name.toLowerCase().split(' ')[0].replace(/^mushrooms$/,'mushroom').replace(/^strawberries$/,'strawberry')))).find(Boolean);
        if(!hit){msg.textContent='No confident food match. Search below or try cloud analysis.';return}
        query.value=hit.name;lookup();
        msg.textContent='Possible match · '+hit.name+'. Confirm the food and servings below. Portion size is not measured.';
      }catch{modelPromise=null;msg.textContent='Could not run the photo model. Search your foods below.'}
      finally{clearTimeout(timer);el('phoneScan').disabled=false}
    };
    lookup();
    function status(t,loading=false){const box=el('scanStatus');box.replaceChildren();if(loading){const spin=document.createElement('span');spin.className='scan-spinner';box.append(spin)}box.append(document.createTextNode(String(t)))}
    function token(){try{return typeof session!=="undefined" ? session?.access_token : null}catch{return null}}
    function updateQuota(q){
      if(!q||!Number.isFinite(Number(q.remaining))||!Number.isFinite(Number(q.limit)))return;
      resetAt=q.resetAt||null;
      const remaining=Math.max(0,Number(q.remaining)),limit=Number(q.limit),used=Number(q.used??(limit-remaining));
      quotaRemaining=remaining;
      renderQuota(remaining,limit,used);
      if(quotaTimer)clearInterval(quotaTimer);
      quotaTimer=setInterval(()=>renderQuota(remaining,limit,used),1000);
    }
    function renderQuota(remaining,limit,used){
      let resetText='Resets at midnight UTC';
      if(resetAt){
        const ms=Math.max(0,new Date(resetAt).getTime()-Date.now());
        const hh=Math.floor(ms/3600000),mm=Math.floor((ms%3600000)/60000),ss=Math.floor((ms%60000)/1000);
        resetText='Resets in '+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0');
      }
      el('scanQuota').innerHTML='<strong>'+remaining+' / '+limit+' free AI requests left today</strong><span class="small">'+used+' used · '+resetText+'</span>';
      el('scanAnalyse').disabled=busy||remaining<=0;
      if(remaining<=0&&!busy)status('Daily free AI allowance used. It resets at midnight UTC.');
    }
    async function api(body,signal,retried=false){
      if(typeof sessionExpiresSoon==="function"&&sessionExpiresSoon(120))await refreshSession();
      const access=token();
      if(!access)throw new Error('Please sign in to Lyse before using Scan.');
      let response;const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),body.action==="analyse"?28000:15000);const abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)controller.abort();
      try{
        response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+access},body:JSON.stringify(body),signal:controller.signal});
      }catch(e){
        if(e?.name==='AbortError'){if(signal?.aborted)throw e;throw new Error('The free AI service took too long. Try again.');}
        throw new Error('Could not reach Lyse Scan. Check your internet connection and try again.');
      }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
      if(response.status===401&&!retried&&await refreshSession())return api(body,signal,true);
      const data=await response.json().catch(()=>({}));
      if(data?.provider==='Gemini'){clearInterval(quotaTimer);quotaRemaining=null;el('scanQuota').textContent='Google Gemini · Free tier limits apply';el('scanAnalyse').disabled=busy}else if(data?.quota)updateQuota(data.quota);
      if(!response.ok)throw new Error(data?.error||('Scan request failed ('+response.status+').'));
      return data;
    }
    async function refreshQuota(){
      if(!token()){el('scanQuota').textContent='Sign in to see your daily AI allowance.';return}
      try{await api({action:'quota'})}
      catch(e){el('scanQuota').textContent=e.message||'Daily AI allowance could not be loaded.'}
    }
    function previews(){
      previewUrls.forEach(u=>URL.revokeObjectURL(u));previewUrls=[];
      el('scanPreviews').innerHTML='';
      files.forEach((f,i)=>{
        const u=URL.createObjectURL(f),card=document.createElement('div');card.className='scan-preview';previewUrls.push(u);
        card.innerHTML='<img alt="" loading="lazy" decoding="async"><button type="button" aria-label="Remove image">×</button>';
        card.querySelector('img').src=u;
        card.querySelector('button').onclick=()=>{files.splice(i,1);previews()};
        el('scanPreviews').appendChild(card);
      });
      el('scanCount').textContent=files.length?files.length+' image'+(files.length===1?'':'s')+' selected':'No images selected';
    }
    function addFiles(list){for(const f of Array.from(list||[])){if(f.type&&f.type.startsWith('image/'))files.push(f)}previews()}
    const input=el('scanFiles'),drop=el('scanDrop');
    drop.onclick=()=>input.click();
    drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}};
    input.onchange=()=>{addFiles(input.files);input.value=''};
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};
    drop.ondragleave=()=>drop.classList.remove('drag');
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)};

    function cancelRun(){
      runNumber++;
      if(activeController){activeController.abort();activeController=null}
      busy=false;el('scanResults').dataset.running='0';el('scanResultText').dispatchEvent(new Event('scan-finished'));
      el('scanAnalyse').disabled=quotaRemaining===0;
      el('scanAnalyse').textContent='Analyse with cloud AI';el('scanCancel').classList.add('hidden');
      el('scanProgress').classList.add('hidden');
    }
    el('scanCancel').onclick=()=>{cancelRun();status('Analysis cancelled. Existing partial results can be reviewed.');};
    el('scanClear').onclick=()=>{
      cancelRun();files=[];previews();el('scanResults').classList.add('hidden');el('scanResultText').textContent='';
      if(quotaTimer)clearInterval(quotaTimer);
      refreshQuota();
    };

    async function prepareImage(file){
      const objectUrl=URL.createObjectURL(file);
      try{
        const img=new Image();
        await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('A photo could not be opened on this device. Try a JPG or PNG version.'));img.src=objectUrl});
        const maxEdge=960,scale=Math.min(1,maxEdge/Math.max(img.naturalWidth,img.naturalHeight));
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const ctx=canvas.getContext('2d');
        if(!ctx)throw new Error('This browser could not prepare the image.');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Image compression failed. Please try another photo.')),'image/jpeg',0.74));
        return await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(new Error('The prepared image could not be read.'));
          reader.readAsDataURL(blob);
        });
      }finally{URL.revokeObjectURL(objectUrl)}
    }

    el('scanAnalyse').onclick=async()=>{
      if(busy)return;
      if(!files.length&&!el('scanPrompt').value.trim()){status('Add a photo or write a meal description first.');return}
      if(!token()){status('Please sign in to Lyse before scanning.');return}
      busy=true;const thisRun=++runNumber;const chosen=files.slice();let ingredients=[];const notes=el('scanPrompt').value;const batches=chosen.length?Array.from({length:Math.ceil(chosen.length/BATCH_SIZE)},(_,i)=>chosen.slice(i*BATCH_SIZE,(i+1)*BATCH_SIZE)):[[]];
      el('scanResults').classList.remove('hidden');el('scanResults').dataset.running='1';el('scanResultText').textContent='';
      el('scanAnalyse').disabled=true;el('scanAnalyse').textContent='Analysing…';
      el('scanProgress').classList.remove('hidden');el('scanProgress').querySelector('i').style.width='0%';
      const totalBatches=batches.length;el('scanCancel').classList.remove('hidden');
      try{
        for(let index=0;index<batches.length;index++){const offset=index*BATCH_SIZE;
          if(thisRun!==runNumber)return;
          const batch=batches[index],batchNo=index+1;
          status('Preparing images '+(offset+1)+'–'+(offset+batch.length)+' of '+chosen.length+'…',true);
          const imageData=[];for(const photo of batch){if(thisRun!==runNumber)return;imageData.push(await prepareImage(photo))}
          if(thisRun!==runNumber)return;
          activeController=new AbortController();
          status('AI analysing batch '+batchNo+' of '+totalBatches+'…',true);
          const data=await api({action:'analyse',images:imageData,notes},activeController.signal);
          activeController=null;
          if(thisRun!==runNumber)return;
          ingredients=ingredients.concat(Array.isArray(data.ingredients)?data.ingredients:[]);
          el('scanResultText').textContent=JSON.stringify({ingredients});
          const completed=Math.min(offset+batch.length,chosen.length);
          el('scanProgress').querySelector('i').style.width=(batchNo/totalBatches*100)+'%';
          status('Analysed '+completed+' of '+chosen.length+' images · '+batchNo+' of '+totalBatches+' requests used.');
          if(data.quota&&Number(data.quota.remaining)<=0&&completed<chosen.length){
            status('Daily allowance reached. Partial results are ready to review.');
            break;
          }
        }
        if(thisRun===runNumber){
          el('scanProgress').classList.add('hidden');
          if(ingredients.length)status('Finished. Check the ingredient portions and estimates before saving. Multiple batches may contain duplicate views.');
          else status('The AI could not identify separate food components. Try another photo or add more meal notes.');
        }
      }catch(e){
        if(thisRun===runNumber&&e?.name!=='AbortError'){
          el('scanProgress').classList.add('hidden');
          status((ingredients.length?'Partial results saved below. ':'')+(e?.message||'Scan failed. Please try again.'));
          if(!ingredients.length){el('scanResults').classList.add('hidden');status('Cloud scan failed. Use the on-device button or search above. '+(e?.message||''))}
        }
      }finally{
        if(thisRun===runNumber){
          busy=false;activeController=null;el('scanResults').dataset.running='0';el('scanResultText').dispatchEvent(new Event('scan-finished'));
          el('scanAnalyse').disabled=quotaRemaining===0;el('scanAnalyse').textContent='Analyse with cloud AI';el('scanCancel').classList.add('hidden');
        }
      }
    };
    el('scanCopy').onclick=()=>navigator.clipboard?.writeText(el('scanResultText').textContent).then(()=>status('Copied result to clipboard.')).catch(()=>status('Clipboard access was blocked by this browser.'));
    tab.onclick=()=>{
      tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===tab));
      document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));
      page.classList.add('on');lookup();refreshQuota();
    };
    tabs.querySelectorAll('button:not([data-p="scan"])').forEach(b=>{
      const old=b.onclick;
      b.onclick=()=>{
        if(old)old.call(b);
        else{
          tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
          document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));
          const target=document.getElementById(b.dataset.p==='foods'?'foodsPage':b.dataset.p);
          target?.classList.add('on');
          if(b.dataset.p==='progress')setTimeout(()=>window.charts?.(),50);
        }
      };
    });
    previews();
    refreshQuota();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
