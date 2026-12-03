/* Ingredient-level scan review actions for Lyse. */
(function(){
 const extra='You are a food macro extraction assistant. Return ONLY valid JSON in exactly this format: {"ingredients":[{"name":"ingredient","serving":"estimated portion with units","calories":123,"protein":12.3,"carbs":4.5,"fat":6.7,"notes":"uncertainty"}]}. List EVERY distinct visible food component as a separate ingredient object. NEVER combine a meal into one entry or return only meal totals. Give each ingredient its own estimated portion and calories/protein/carbs/fat. Include visible meat, starch, vegetables, sauces, dairy, oils, toppings and sides separately. Do not invent ingredients that are not visible. Use numeric macros. If no food is visible, return {"ingredients":[]}.';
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
         if(n&&[calories,protein,carbs,fat].every(x=>Number.isFinite(x)&&x>=0))out.push({name:n,serving,calories,protein,carbs,fat,notes:String(v.notes||'')});
       });
     }catch(e){}
   }
   return out;
 }
 function install(){
   const prompt=document.getElementById('scanPrompt'),analyse=document.getElementById('scanAnalyse'),results=document.getElementById('scanResults'),raw=document.getElementById('scanResultText');
   if(!prompt||!analyse||!results||!raw){setTimeout(install,250);return}
   analyse.addEventListener('click',()=>{if(!prompt.value.includes('Return ONLY valid JSON'))prompt.value=(prompt.value?prompt.value+'\n\n':'')+extra;},true);
   const wrap=document.createElement('div');wrap.id='scanFoodActions';wrap.style.marginTop='12px';
   wrap.innerHTML='<div id="scanMacroTable" style="width:100%;overflow-x:auto"></div><div id="scanActionStatus" class="notice hidden" style="margin-top:10px"></div><div class="scan-actions" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 42px;gap:8px;margin-top:12px"><button id="scanLogMeal" class="btn" type="button" disabled>Log meal</button><button id="scanAddLibrary" class="btn alt" type="button" disabled>Quick add to Custom</button><button id="scanDismiss" class="btn remove" type="button" aria-label="Cancel" title="Cancel" style="font-size:20px;padding:8px">×</button></div>';
   results.appendChild(wrap);
   const table=document.getElementById('scanMacroTable'),message=document.getElementById('scanActionStatus'),log=document.getElementById('scanLogMeal'),add=document.getElementById('scanAddLibrary');
   let current=[];
   function say(t,bad){message.textContent=t;message.classList.remove('hidden','danger','success');message.classList.add(bad?'danger':'success')}
   function refresh(){
     current=getItems(raw.textContent);
     if(!current.length){table.innerHTML='<div class="notice warn">No valid separate ingredient macros were returned. Try scanning again and check that the model returns the ingredient JSON format.</div>';log.disabled=true;add.disabled=true;return}
     const rows=current.map(x=>'<tr><td><b>'+esc(x.name)+'</b><div class="small">'+esc(x.serving)+(x.notes?' · '+esc(x.notes):'')+'</div></td><td>'+Math.round(x.calories)+'</td><td>'+x.protein.toFixed(1)+'</td><td>'+x.carbs.toFixed(1)+'</td><td>'+x.fat.toFixed(1)+'</td></tr>').join('');
     table.innerHTML='<table style="width:100%;min-width:490px;border-collapse:collapse;font-size:12px"><thead><tr><th style="text-align:left;padding:8px">Ingredient / serving</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th></tr></thead><tbody>'+rows+'</tbody></table><div class="small" style="margin-top:8px">Every ingredient is kept separate. These are AI estimates; review portions before saving.</div>';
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