/* Lyse weekly cut planner.
   Weekly targets use a fixed 8,000-step/day baseline and a planned 4-session gym week.
   Alpert's 69.3 kcal/kg fat/day figure is shown as a theoretical estimate only, not a safe-deficit prescription. */
(function(){
'use strict';
const $=id=>document.getElementById(id),K=69.3;
const num=(v,d=0)=>Math.round((Number(v)||0)*10**d)/10**d;
const fmt=v=>Math.round(Number(v)||0).toLocaleString('en-AU');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S=()=>state.settings||(state.settings={});
const today=()=>state.selectedDate||(typeof melToday==='function'?melToday():new Date().toISOString().slice(0,10));
const weightAt=d=>typeof weight==='function'?Number(weight(d))||Number(S().startWeight)||65:Number(S().startWeight)||65;
const defaults={steps:8000,util:.65,base:2000,baselineSteps:5000,upperDay:'Friday',mon:'Push',tue:'Pull',absDay:'Tuesday'};
function cfg(){const s=S();for(const [k,v] of Object.entries(defaults))if(s['weekly_'+k]==null)s['weekly_'+k]=v;return s}
function plan(){
 const s=cfg();
 return [
  {day:'Monday',key:'mon',type:s.weekly_mon,desc:'Push or pull'},
  {day:'Tuesday',key:'tue',type:s.weekly_tue,desc:'Push or pull · abs can be added'},
  {day:'Wednesday',type:'Rest',desc:'Recovery'},
  {day:'Thursday',type:'Legs',desc:'Leg day'},
  {day:'Friday',type:s.weekly_upperDay==='Friday'?'Upper':'Rest',desc:s.weekly_upperDay==='Friday'?'Upper session':'Recovery'},
  {day:'Saturday',type:'Rest',desc:'Recovery'},
  {day:'Sunday',type:s.weekly_upperDay==='Sunday'?'Upper':'Rest',desc:s.weekly_upperDay==='Sunday'?'Upper session':'Recovery'}
 ];
}
function workoutBurn(w,mins=60,intensity='Hard'){
 const met={Light:3.5,Moderate:5,Hard:6.5,'Very Hard':8}[intensity]||6.5;
 return met*3.5*w/200*mins*.75; // approximate net rather than gross exercise expenditure
}
function model(){
 const s=cfg(),w=weightAt(today()),bf=Math.max(.03,Math.min(.65,Number(s.fatModelBodyFat??s.bodyFat)||.19));
 const fat=w*bf,ceiling=fat*K,lean=w-fat;
 const mif=(10*w+6.25*(Number(s.heightCm)||169)-5*(Number(s.age)||21)+5);
 const bmr=(370+21.6*lean+mif)/2;
 const base=Number(s.weekly_base)||2000,baseSteps=Number(s.weekly_baselineSteps)||5000,steps=Number(s.weekly_steps)||8000;
 const stepKcalPerStep=w*(Number(s.strideM)||.78)/1000*.5;
 const baselineStepBurn=baseSteps*stepKcalPerStep;
 const plannedStepBurn=steps*stepKcalPerStep;
 const days=plan(),gymDays=days.filter(x=>!['Rest'].includes(x.type));
 const weeklyGym=gymDays.reduce((a,x)=>a+workoutBurn(w,x.type==='Upper'?65:60,'Hard'),0);
 const tdee=base+(plannedStepBurn-baselineStepBurn)+weeklyGym/7;
 const utilisation=Number(s.weekly_util)||.65;
 const requested=ceiling*utilisation;
 const dailyDeficit=Math.min(requested,Math.max(0,tdee-bmr));
 const cal=Math.max(bmr,tdee-dailyDeficit);
 const protein=Math.round(w*2.0),fatTarget=Math.round(w*.8),carbs=Math.max(0,(cal-protein*4-fatTarget*9)/4);
 return{w,bf,fat,ceiling,bmr,base,baseSteps,steps,stepKcalPerStep,weeklyGym,tdee,utilisation,requested,dailyDeficit,cal,protein,fatTarget,carbs,days};
}
function weeklyDates(end){const arr=[];for(let i=6;i>=0;i--)arr.push(typeof addMel==='function'?addMel(end,-i):add(end,-i));return arr}
function extraAllowance(d){
 const a=state.activities?.[d]||{},m=model(),steps=Math.max(0,Number(a.steps)||0);
 const extra=Math.max(0,steps-m.steps),burn=extra*m.stepKcalPerStep;
 return{steps,extra,burn,allowance:burn*.5};
}
function ensure(){
 const host=$('targets');if(!host)return false;
 let card=$('fatLossModel');
 if(!card){
 host.insertAdjacentHTML('afterbegin',`
 <div id="fatLossModel" class="card">
  <div class="section-title"><div><div class="tinycaps">Weekly plan</div><h3 style="margin:3px 0">Fat Loss Intelligence</h3><div class="muted">Your calorie target is planned from your usual week — not recalculated after the day is over.</div></div><span class="pill live">Weekly target</span></div>
  <div id="flmSummary"></div>
  <div class="flm-divider"></div>
  <div class="section-title"><div><b>Your weekly activity plan</b><div class="small">Baseline 8,000 steps every day · four planned gym sessions.</div></div></div>
  <div class="flm-settings">
   <div><label>Daily step baseline</label><input id="flmSteps" class="input" type="number" min="1000" max="30000" step="500"></div>
   <div><label>Baseline maintenance (kcal)</label><input id="flmBase" class="input" type="number" min="1000" max="4000" step="25"></div>
   <div><label>Baseline steps already included</label><input id="flmBaseSteps" class="input" type="number" min="0" max="30000" step="500"></div>
   <div><label>Body fat estimate (%)</label><input id="flmBf" class="input" type="number" min="3" max="65" step=".5"></div>
  </div>
  <div class="flm-plan" id="flmPlan"></div>
  <div class="flm-divider"></div>
  <div class="section-title"><div><b>Extra activity & snack allowance</b><div class="small">Only movement above your 8,000-step baseline earns an optional food allowance.</div></div></div>
  <div id="flmExtra"></div>
  <div class="flm-divider"></div>
  <div class="section-title"><div><b>Rolling weekly overview</b><div class="small">Compares logged intake with your planned weekly expenditure.</div></div></div>
  <div id="flmWeekly"></div>
  <div class="row between" style="margin-top:12px;flex-wrap:wrap"><label class="flm-toggle"><input id="flmEnabled" type="checkbox"> Apply weekly plan to my daily targets</label><button id="flmSave" class="btn" type="button">Save weekly plan</button></div>
  <div class="notice warn" style="margin-top:12px"><b>Model limitation:</b> 69.3 kcal/kg fat/day is a theoretical energy-transfer estimate, not a proven safe deficit or muscle-retention threshold. The 65% utilisation is a conservative planning assumption, not a study-derived safety factor. Energy expenditure and exercise burn are estimates.</div>
 </div>`);
 }
 if(!$('flmStyles')){
 const st=document.createElement('style');st.id='flmStyles';st.textContent=`
 #fatLossModel .flm-divider{height:1px;background:var(--border,#e9edf2);margin:15px 0}
 #fatLossModel .flm-settings{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:12px}
 #fatLossModel .flm-plan{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
 #fatLossModel .flm-daycard{border:1px solid var(--border,#e9edf2);border-radius:11px;padding:10px;min-width:0}
 #fatLossModel .flm-daycard b{display:block;font-size:13px;margin-bottom:5px}
 #fatLossModel .flm-daycard select{width:100%}
 #fatLossModel .flm-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:12px}
 #fatLossModel .flm-primary{background:var(--surface-2,#f7f8fa);border:1px solid var(--border,#e9edf2);border-radius:12px;padding:14px}
 #fatLossModel .flm-primary strong{font-size:28px;letter-spacing:-.04em;display:block;margin:4px 0}
 #fatLossModel .flm-small{font-size:11px;color:var(--muted,#667085);line-height:1.45}
 #fatLossModel .flm-row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--border,#e9edf2);font-size:12px}
 #fatLossModel .flm-toggle{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700}
 #fatLossModel .flm-toggle input{width:17px;height:17px}
 @media(max-width:650px){#fatLossModel .flm-settings{grid-template-columns:repeat(2,minmax(0,1fr))}#fatLossModel .flm-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:380px){#fatLossModel .flm-plan{grid-template-columns:1fr}}
 `;document.head.appendChild(st);
 }
 return true;
}
function render(){
 if(!ensure())return;
 const s=cfg(),m=model(),d=today(),actual=extraAllowance(d);
 $('flmSteps').value=s.weekly_steps;$('flmBase').value=s.weekly_base;$('flmBaseSteps').value=s.weekly_baselineSteps;$('flmBf').value=num(m.bf*100,1);$('flmEnabled').checked=s.fatModelEnabled!==false;
 $('flmSummary').innerHTML=`
 <div class="flm-metrics">
  <div class="flm-primary"><div class="tinycaps">Weekly planned calorie target</div><strong>${fmt(m.cal)} kcal/day</strong><div class="flm-small">Same base target across the week, with optional extra-activity allowance.</div></div>
  <div class="stat"><span>Weekly calorie budget</span><b>${fmt(m.cal*7)} kcal</b><div class="small">Seven days combined</div></div>
  <div class="stat"><span>Planned weekly deficit</span><b>${fmt(m.dailyDeficit*7)} kcal</b><div class="small">~${num(m.dailyDeficit*7/7700,2)} kg fat-equivalent</div></div>
  <div class="stat"><span>Estimated maintenance</span><b>${fmt(m.tdee)} kcal/day</b><div class="small">8k steps + planned training</div></div>
  <div class="stat"><span>Fat-store estimate</span><b>${fmt(m.ceiling)} kcal/day</b><div class="small">${num(m.fat,2)} kg fat × 69.3</div></div>
  <div class="stat"><span>Daily macros</span><b>${m.protein}P · ${num(m.carbs)}C · ${m.fatTarget}F</b><div class="small">Grams per day</div></div>
 </div>`;
 const choices=(v,opts)=>opts.map(x=>'<option '+(x===v?'selected':'')+'>'+x+'</option>').join('');
 $('flmPlan').innerHTML=m.days.map(x=>{
 const select=x.key==='mon'||x.key==='tue'?'<select class="input" data-plan="'+x.key+'">'+choices(s['weekly_'+x.key],['Push','Pull'])+'</select>':x.day==='Friday'||x.day==='Sunday'?'<span class="flm-small">'+(s.weekly_upperDay===x.day?'Upper session':'Rest')+'</span>':x.type==='Rest'?'<span class="flm-small">Recovery day</span>':'<span class="flm-small">Leg session</span>';
 const extra=x.key==='tue'?'<label class="flm-toggle" style="margin-top:7px"><input type="checkbox" id="flmAbs" '+(s.weekly_absDay==='Tuesday'?'checked':'')+'> Include abs</label>':x.key==='mon'?'<label class="flm-toggle" style="margin-top:7px"><input type="checkbox" id="flmAbsMon" '+(s.weekly_absDay==='Monday'?'checked':'')+'> Include abs</label>':'';
 return '<div class="flm-daycard"><b>'+x.day+'</b>'+select+extra+'</div>'
 }).join('');
 $('flmPlan').insertAdjacentHTML('beforeend','<div class="flm-daycard"><b>Upper day</b><select class="input" id="flmUpper">'+choices(s.weekly_upperDay,['Friday','Sunday'])+'</select><div class="flm-small">Choose Friday or Sunday — the other stays a rest day.</div></div>');
 $('flmExtra').innerHTML='<div class="flm-metrics"><div class="stat"><span>Steps today</span><b>'+fmt(actual.steps)+'</b><div class="small">Baseline '+fmt(m.steps)+'</div></div><div class="stat"><span>Steps above baseline</span><b>'+fmt(actual.extra)+'</b><div class="small">Only extra steps count</div></div><div class="stat"><span>Optional snack allowance</span><b>'+fmt(actual.allowance)+' kcal</b><div class="small">50% of estimated extra step burn</div></div></div><div class="flm-small" style="margin-top:8px">Update actual steps in the Check-in tab. The allowance is a flexible estimate, not calories you must eat back.</div>';
 const dates=weeklyDates(d),rows=dates.map(date=>{const a=state.activities?.[date]||{},food=(state.logs||[]).filter(x=>x.date===date).reduce((n,x)=>n+(+x.calories||0),0),logged=(state.logs||[]).some(x=>x.date===date);return '<div class="flm-row"><span>'+esc(typeof prettyDate==='function'?prettyDate(date):date)+' · '+fmt(a.steps||0)+' steps</span><b>'+(logged?fmt(food)+' kcal logged':'No food log')+'</b></div>'}).join('');
 const daysWithFood=dates.filter(date=>(state.logs||[]).some(x=>x.date===date));
 const avgIntake=daysWithFood.length?daysWithFood.reduce((n,date)=>n+(state.logs||[]).filter(x=>x.date===date).reduce((a,x)=>a+(+x.calories||0),0),0)/daysWithFood.length:0;
 $('flmWeekly').innerHTML='<div class="flm-metrics"><div class="stat"><span>Food-logged days</span><b>'+daysWithFood.length+'/7</b></div><div class="stat"><span>Average logged intake</span><b>'+(daysWithFood.length?fmt(avgIntake)+' kcal':'—')+'</b></div><div class="stat"><span>Weekly planned budget</span><b>'+fmt(m.cal*7)+' kcal</b></div></div>'+rows;
 $('flmSave').onclick=savePlan;
}
function savePlan(){
 const s=cfg(),steps=Number($('flmSteps').value),base=Number($('flmBase').value),baseSteps=Number($('flmBaseSteps').value),bf=Number($('flmBf').value);
 if(!(steps>=1000&&steps<=30000)||!(base>=1000&&base<=4000)||!(baseSteps>=0&&baseSteps<=30000)||!(bf>=3&&bf<=65)){alert('Please enter valid steps, maintenance and body-fat values.');return}
 s.weekly_steps=steps;s.weekly_base=base;s.weekly_baselineSteps=baseSteps;s.fatModelBodyFat=bf/100;s.bodyFat=bf/100;
 s.weekly_mon=$('[data-plan="mon"]').value;s.weekly_tue=$('[data-plan="tue"]').value;s.weekly_upperDay=$('flmUpper').value;s.weekly_absDay=$('flmAbs')?.checked?'Tuesday':$('flmAbsMon')?.checked?'Monday':'None';s.fatModelEnabled=$('flmEnabled').checked;
 save();renderAll();
}
function install(){
 if(typeof state==='undefined'||!state||typeof target!=='function'||typeof renderTargets!=='function')return false;
 if(window.__lyseWeeklyPlanInstalled)return true;window.__lyseWeeklyPlanInstalled=true;
 const previousTarget=target;
 target=function(){const t=previousTarget(),m=model();if(S().fatModelEnabled===false)return t;const cal=m.cal,def=Math.max(0,m.tdee-cal),dailyLoss=def/7700,weeklyDef=def*7,weeklyLoss=dailyLoss*7;return{...t,maint:m.tdee,cal,def,dailyLoss,weeklyDef,weeklyLoss,pro:m.protein,fat:m.fatTarget,carb:m.carbs,raw:cal,st:'WEEKLY ACTIVITY PLAN ACTIVE',weeklyModel:m}};
 const previousRender=renderTargets;
 renderTargets=function(){previousRender.apply(this,arguments);render()};
 const prevToday=renderToday;
 renderToday=function(){prevToday.apply(this,arguments);};
 render();
 return true;
}
if(!install()){let tries=0;const timer=setInterval(()=>{if(install()||++tries>180)clearInterval(timer)},100)}
})();