/* Ingredient-level scan review actions for Lyse. */
(function(){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const id=p=>p+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);
 function getItems(raw){
   const blocks=String(raw||'').split(/────────────────────/);
   let out=[];
   for(const block of blocks){
     const start=block.indexOf('{'),end=block.lastIndexOf('}');
     if(start<0||end<=start)continue;
     try{
       const obj=JSON.parse(block.slice(start,end+1));
       const arr=Array.isArray(obj)?obj:(obj.ingredients||obj.items||obj.components||[]);
       if(!Array.isArray(arr))continue;
       arr.forEach(v=>{
         const n=String(v.name||v.ingredient||v.food||'').trim();
         const serving=String(v.serving||v.portion||v.quantity||'estimated portion');
         const calories=Number(v.calories!==undefined?v.calories:v.kcal);
         const protein=Number(v.protein!==undefined?v.protein:v.protein_g);
         const carbs=Number(v.carbs!==undefined?v.carbs:v.carbs_g);
         const fat=Number(v.fat!==undefined?v.fat:v.fat_g);
         if(n&&[calories,protein,carbs,fat].every(x=>Number.isFinite(x)&&x>=0))out.push({
           name:n,serving,calories,protein,carbs,fat,
           brand:String(v.brand||''),
           productName:String(v.product_name||v.productName||''),
           productVerification:String(v.productVerification||''),
           productMatch:v.productMatch||null,
           notes:String(v.notes||'')
         });
       });
     }catch(e){}
   }
   return out;
 }
 function install(){
   const prompt=document.getElementById('scanPrompt'),analyse=document.getElementById('scanAnalyse'),results=document.getElementById('scanResults'),raw=document.getElementById('scanResultText');
   if(!prompt||!analyse||!results||!raw){setTimeout(install,250);return}
   const style=document.createElement('style');
   style.textContent=`
     #scanFoodActions{margin-top:16px}
     #scanFoodActions .scan-ingredient-list{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
     #scanFoodActions .scan-ingredient{min-width:0;padding:14px;border:1px solid var(--border,#dfe5ef);border-radius:14px;background:var(--surface-2,#f8fafc);box-shadow:0 1px 2px rgba(15,23,42,.04)}
     #scanFoodActions .scan-ingredient-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px}
     #scanFoodActions .scan-ingredient-name{font-size:14px;line-height:1.35;font-weight:750;overflow-wrap:anywhere}
     #scanFoodActions .scan-ingredient-serving{font-size:12px;line-height:1.45;color:var(--muted,#64748b);margin-top:4px;overflow-wrap:anywhere}
     #scanFoodActions .scan-verified{font-size:10px;line-height:1.3;font-weight:700;padding:5px 7px;border-radius:999px;background:#e8f5ed;color:#24633b;white-space:normal;text-align:center;flex:0 0 auto;max-width:112px}
     #scanFoodActions .scan-estimate{font-size:10px;line-height:1.3;padding:5px 7px;border-radius:999px;background:rgba(100,116,139,.12);color:var(--muted,#64748b);white-space:nowrap;flex:0 0 auto}
     #scanFoodActions .scan-macros{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
     #scanFoodActions .scan-macro{min-width:0;padding:9px 6px;border-radius:10px;background:var(--surface,#fff);text-align:center}
     #scanFoodActions .scan-macro-value{font-size:15px;line-height:1.2;font-weight:750;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
     #scanFoodActions .scan-macro-label{font-size:10px;line-height:1.3;color:var(--muted,#64748b);margin-top:4px}
     #scanFoodActions .scan-product-note,#scanFoodActions .scan-ingredient-note{font-size:11px;line-height:1.5;color:var(--muted,#64748b);margin-top:9px;overflow-wrap:anywhere}
     #scanFoodActions .scan-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 42px;gap:8px;margin-top:14px}
     #scanFoodActions .scan-actions button{min-width:0;white-space:normal;line-height:1.25}
     @media(max-width:420px){
       #scanFoodActions .scan-ingredient{padding:12px}
       #scanFoodActions .scan-ingredient-head{gap:7px}
       #scanFoodActions .scan-macros{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
       #scanFoodActions .scan-macro{padding:10px 7px}
       #scanFoodActions .scan-actions{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
       #scanFoodActions #scanDismiss{grid-column:1/-1;width:100%}
     }
   `;
   document.head.appendChild(style);
   const wrap=document.createElement('div');wrap.id='scanFoodActions';
   wrap.innerHTML='<div id="scanMacroTable" class="scan-ingredient-list"></div><div id="scanActionStatus" class="notice hidden" style="margin-top:12px"></div><div class="scan-actions"><button id="scanLogMeal" class="btn" type="button" disabled>Log meal</button><button id="scanAddLibrary" class="btn alt" type="button" disabled>Quick add to Custom</button><button id="scanDismiss" class="btn remove" type="button" aria-label="Cancel" title="Cancel" style="font-size:20px;padding:8px">×</button></div>';
   results.appendChild(wrap);
   const table=document.getElementById('scanMacroTable'),message=document.getElementById('scanActionStatus'),log=document.getElementById('scanLogMeal'),add=document.getElementById('scanAddLibrary');
   let current=[];
   function say(t,bad){message.textContent=t;message.classList.remove('hidden','danger','success');message.classList.add(bad?'danger':'success')}
   function refresh(){
     current=getItems(raw.textContent);
     if(!current.length){table.innerHTML='<div class="notice warn">No valid separate ingredient macros were returned. Try scanning again and check that the model returns the ingredient JSON format.</div>';log.disabled=true;add.disabled=true;return}
     const rows=current.map(x=>{
       const matched=x.productVerification==='matched';
       const title=[x.brand,x.productName].filter(Boolean).join(' · ');
       const macro=(value,label)=>'<div class="scan-macro"><div class="scan-macro-value">'+value+'</div><div class="scan-macro-label">'+label+'</div></div>';
       return '<article class="scan-ingredient"><div class="scan-ingredient-head"><div style="min-width:0"><div class="scan-ingredient-name">'+esc(x.name)+'</div><div class="scan-ingredient-serving">'+esc(x.serving)+'</div></div><span class="'+(matched?'scan-verified':'scan-estimate')+'">'+(matched?'Product matched':'AI estimate')+'</span></div><div class="scan-macros">'+macro(Math.round(x.calories),'kcal')+macro(x.protein.toFixed(1)+'g','Protein')+macro(x.carbs.toFixed(1)+'g','Carbs')+macro(x.fat.toFixed(1)+'g','Fat')+'</div>'+(title?'<div class="scan-product-note">'+esc(title)+'</div>':'')+(x.notes?'<div class="scan-ingredient-note">'+esc(x.notes)+'</div>':'')+'</article>';
     }).join('');
     table.innerHTML=rows+'<div class="small" style="line-height:1.5;margin-top:2px">Each ingredient is listed separately. Review the portion sizes and estimates before saving.</div>';
     log.disabled=false;add.disabled=false;
   }
   const observer=new MutationObserver(()=>{if(!results.classList.contains('hidden'))refresh()});
   observer.observe(raw,{childList:true,subtree:true,characterData:true});
   log.onclick=()=>{
     if(!current.length||(typeof state==='undefined'||!state)){say('No valid ingredient breakdown is available.',true);return}
     const date=state.selectedDate||new Date().toISOString().slice(0,10);state.logs=state.logs||[];
     current.forEach(x=>{const known=(state.foods||[]).find(f=>String(f.name||'').trim().toLowerCase()===x.name.toLowerCase());state.logs.push({id:id('l_scan'),date,foodId:known?known.id:id('f_scan'),foodName:x.name,serving:x.serving,qty:1,calories:x.calories,protein:x.protein,carbs:x.carbs,fat:x.fat,notes:'Local AI scan estimate — ingredient logged separately'})});
     save();renderAll();say('Logged '+current.length+' separate ingredients to '+date+'.');log.disabled=true;
   };
   add.onclick=()=>{
     if(!current.length||(typeof state==='undefined'||!state)){say('No valid ingredient breakdown is available.',true);return}
     state.foods=state.foods||[];let added=0,skipped=0;
     current.forEach(x=>{if(state.foods.some(f=>String(f.name||'').trim().toLowerCase()===x.name.toLowerCase())){skipped++;return}state.foods.unshift({id:id('f_scan'),name:x.name,serving:x.serving,calories:x.calories,protein:x.protein,carbs:x.carbs,fat:x.fat,category:'Custom',source:'Lyse local AI scan estimate'});added++});
     save();renderAll();say('Added '+added+' ingredient'+(added===1?'':'s')+' to Custom'+(skipped?'; skipped '+skipped+' existing item'+(skipped===1?'':'s')+'.':'')+' No diary entries were created.');add.disabled=true;
   };
   document.getElementById('scanDismiss').onclick=()=>{
     current=[];raw.textContent='';table.innerHTML='';message.classList.add('hidden');log.disabled=true;add.disabled=true;
     const clear=document.getElementById('scanClear');if(clear)clear.click();results.classList.add('hidden');
   };
   document.getElementById('scanCopy').addEventListener('click',()=>{});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();