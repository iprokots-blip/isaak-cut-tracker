/* Lyse Scan — local browser vision model. Images are processed on-device. */
(() => {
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
        <div class="section-title"><div><h3 style="margin:0 0 4px">Lyse Scan</h3><div class="muted">Free, on-device food estimates. Your images stay on this device.</div></div><span class="pill">Local AI</span></div>
        <div class="notice" style="margin-top:12px">First scan downloads a compact model (about 150 MB) and caches it in this browser. Later scans reuse it. Requires a WebGPU-capable browser and internet for the first download.</div>
      </div>
      <div class="scan-shell">
        <div class="card">
          <h3>1. Add images</h3>
          <input id="scanFiles" class="hidden" type="file" accept="image/*" multiple>
          <div id="scanDrop" class="scan-drop" role="button" tabindex="0"><div style="font-size:28px">＋</div><b>Choose or drop images here</b><div class="muted" style="margin-top:5px">Select multiple images. No Lyse image-count limit.</div></div>
          <div id="scanPreviews" class="scan-preview-grid"></div>
          <div class="row between" style="margin-top:12px"><span id="scanCount" class="muted">No images selected</span><button id="scanClear" class="btn alt" type="button">Clear images</button></div>
        </div>
        <div class="card">
          <h3>2. Description</h3>
          <label for="scanPrompt">Meal notes (optional)</label>
          <textarea id="scanPrompt" class="input scan-textarea" placeholder="E.g. homemade air-fried potatoes, one whole egg, mixed vegetables and lamb. The two large pieces are mostly bone."></textarea>
          <button id="scanAnalyse" class="btn" type="button" style="margin-top:12px;width:100%">Analyse</button>
          <div id="scanStatus" class="scan-status muted" style="margin-top:12px" aria-live="polite">Model loads when you run your first scan.</div>
          <div id="scanProgress" class="scan-progress hidden"><i></i></div>
        </div>
      </div>
      <div id="scanResults" class="card hidden"><div class="section-title"><h3 style="margin:0">Ingredient breakdown</h3><button id="scanCopy" class="btn alt" type="button">Copy result</button></div><div id="scanResultText" class="scan-output" style="margin-top:12px"></div></div>
    `;
    document.querySelector('.wrap').appendChild(page);
    let files=[],worker=null,busy=false,results=[];
    const el=id=>document.getElementById(id);
    function status(t,loading=false){el('scanStatus').innerHTML=(loading?'<span class="scan-spinner"></span>':'')+t}
    function previews(){
      el('scanPreviews').innerHTML='';
      files.forEach((f,i)=>{const u=URL.createObjectURL(f),card=document.createElement('div');card.className='scan-preview';card.innerHTML='<img alt=""><button type="button" aria-label="Remove image">×</button>';card.querySelector('img').src=u;card.querySelector('button').onclick=()=>{URL.revokeObjectURL(u);files.splice(i,1);previews()};el('scanPreviews').appendChild(card)});
      el('scanCount').textContent=files.length?files.length+' image'+(files.length===1?'':'s')+' selected':'No images selected';
    }
    function addFiles(list){for(const f of list){if(f.type&&f.type.startsWith('image/'))files.push(f)}previews()}
    const input=el('scanFiles'),drop=el('scanDrop');
    drop.onclick=()=>input.click();drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}};
    input.onchange=()=>{addFiles(input.files);input.value=''};
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)};
    el('scanClear').onclick=()=>{files=[];previews();el('scanResults').classList.add('hidden');el('scanResultText').textContent='';results=[]};
    function ensureWorker(){
      if(worker)return worker;
      worker=new Worker('./scan-worker.js?v=1',{type:'module'});
      worker.onmessage=e=>{
        const d=e.data||{};
        if(d.type==='status')status(d.message,true);
        if(d.type==='progress'){
          const p=el('scanProgress');p.classList.remove('hidden');
          const bar=p.querySelector('i');
          if(typeof d.progress==='number'){bar.style.width=Math.max(0,Math.min(100,d.progress))+'%';status('Downloading local model… '+Math.round(d.progress)+'%',true)}
          else status(d.name?'Loading '+d.name.split('/').pop()+'…':'Preparing local model…',true);
        }
        if(d.type==='ready'){el('scanProgress').classList.add('hidden');status('Local AI ready.')}
        if(d.type==='result'){
          results[d.index-1]=d.text;
          const display=results.map((v,i)=>'IMAGE '+(i+1)+'\n'+(v||'')).join('\n\n────────────────────\n\n');
          el('scanResultText').textContent=display;
          if(d.index===files.length){el('scanProgress').classList.add('hidden');status('Finished. Check the ingredient portions and estimates before saving.');busy=false;el('scanAnalyse').disabled=false;el('scanAnalyse').textContent='Analyse'}
          else {const next=d.index;worker.postMessage({type:'analyse',file:files[next],prompt:el('scanPrompt').value,index:next+1,total:files.length})}
        }
        if(d.type==='error'){
          el('scanProgress').classList.add('hidden');status('Scan failed: '+d.message);busy=false;el('scanAnalyse').disabled=false;el('scanAnalyse').textContent='Analyse';
        }
      };
      worker.onerror=e=>{el('scanProgress').classList.add('hidden');status('Local AI worker error: '+(e.message||'Unknown error'));busy=false;el('scanAnalyse').disabled=false;el('scanAnalyse').textContent='Analyse'};
      return worker;
    }
    el('scanAnalyse').onclick=()=>{
      if(busy)return;
      if(!files.length){status('Add at least one image first.');return}
      if(!navigator.gpu){status('WebGPU is not available. Please use the latest Chrome or Edge with hardware acceleration enabled. Lyse will not switch to slow CPU mode.');return}
      busy=true;results=[];el('scanResultText').textContent='';el('scanResults').classList.remove('hidden');el('scanAnalyse').disabled=true;el('scanAnalyse').textContent='Loading…';status('Starting local AI…',true);el('scanProgress').classList.remove('hidden');el('scanProgress').querySelector('i').style.width='0%';
      ensureWorker().postMessage({type:'analyse',file:files[0],prompt:el('scanPrompt').value,index:1,total:files.length});
    };
    el('scanCopy').onclick=()=>navigator.clipboard?.writeText(el('scanResultText').textContent).then(()=>status('Copied result to clipboard.')).catch(()=>status('Clipboard access was blocked by this browser.'));
    tab.onclick=()=>{tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===tab));document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));page.classList.add('on')};
    tabs.querySelectorAll('button:not([data-p="scan"])').forEach(b=>{const old=b.onclick;b.onclick=()=>{if(old)old.call(b);else{tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));const target=document.getElementById(b.dataset.p==='foods'?'foodsPage':b.dataset.p);target?.classList.add('on');if(b.dataset.p==='progress')setTimeout(()=>window.charts?.(),50)}}});
    previews();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
