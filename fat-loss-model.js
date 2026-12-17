/* Lyse daily activity log + rolling weekly calorie plan. */
(function(){
'use strict';
const $=id=>document.getElementById(id),K=69.3;
const fmt=v=>Math.round(Number(v)||0).toLocaleString('en-AU');
const n=(v,d=0)=>Math.round((Number(v)||0)*10**d)/10**d;
const S=()=>state.settings||(state.settings={});
const day=()=>state.selectedDate||(typeof melToday==='function'?melToday():new Date().toISOString().slice(0,10));
const wt=d=>typeof weight==='function'?Number(weight(d))||Number(S().startWeight)||65:Number(S().startWeight)||65;
const shiftDay=(d,delta)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+delta);return x.toISOString().slice(0,10)};
function calc(){
 const s=S();if(!s._fatModelUtilSet){s.weekly_util=1;s._fatModelUtilSet=true;}
 const d=day(),w=wt(d);
 const bfRows=Object.entries(state.bodyFatEstimates||{}).filter(([date,v])=>date<=d&&Number(v)>0).sort((a,b)=>a[0].localeCompare(b[0]));
 const bf=Math.max(.03,Math.min(.65,bfRows.length?Number(bfRows[bfRows.length-1][1])/100:Number(s.fatModelBodyFat??s.bodyFat)||.19));
 const bmr=10*w+6.25*(Number(s.heightCm)||169)-5*(Number(s.age)||21)+5;
 if(!s._sedentaryBaselineV2){if(!Number(s.weekly_base)||Number(s.weekly_base)===2000)s.weekly_base=1910;s._sedentaryBaselineV2=true;if(typeof save==="function")save();}
 const base=Number(s.weekly_base)||1910,baseSteps=Number(s.weekly_baselineSteps)||5000;
 const low=Math.max(0,Number(s.weekly_steps_low??6000)),high=Math.max(low,Number(s.weekly_steps_high??10000)),usualSteps=(low+high)/2;
 const sessions=Math.max(0,Math.min(7,Number(s.weekly_sessions??4)));
 const stepRate=w*(Number(s.strideM)||.78)/1000*.5;
 const metMap={Light:2.8,Moderate:3.3,Hard:4,"Very Hard":4.5};
 function dayActivity(date){
  const a=state.activities?.[date];
  if(!a||typeof a!=="object")return (usualSteps-baseSteps)*stepRate+sessions*237/7;
  const actualSteps=a.steps===null||a.steps===undefined||a.steps===""?usualSteps:Math.max(0,Number(a.steps)||0);
  const actualStepAdj=(actualSteps-baseSteps)*stepRate;
  const mins=Math.max(0,Number(a.minutes)||(a.workout&&a.workout!=="Rest"?60:0)),hasWorkout=!!a.workout&&a.workout!=="Rest"&&mins>0;
  const workout=hasWorkout?Math.max(0,((metMap[a.intensity]||4.5)-1)*3.5*wt(date)/200*mins):0;
  let workExtra=0;const work=typeof window.workEstimate==="function"?window.workEstimate(date):null;
  if(work?.active)workExtra=a.workStepsOverlap!==false?Math.max(0,(Number(work.mid)||0)-Math.max(0,actualSteps-baseSteps)*stepRate):Number(work.mid)||0;
  return actualStepAdj+workout+workExtra;
 }
 const days=Array.from({length:7},(_,i)=>shiftDay(d,i-6));
 const activityValues=days.map(dayActivity),activityAverage=activityValues.reduce((a,b)=>a+b,0)/7;const absSessions=days.filter(date=>!!state.activities?.[date]?.abs).length;
 const tdee=base+activityAverage;
 const todayActivity=dayActivity(d),todayEstimate=base+todayActivity;
 const theoretical=w*bf*K,util=Math.max(0,Math.min(1,Number(s.weekly_util??1)));
 // Keep the planned rate conservative as leanness increases. The body-fat energy
 // estimate is only an upper bound; it is never treated as a target to exhaust.
 const weeklyRate = Math.max(.004, Math.min(.01, .004 + (bf - .10) * .025));
 const rateCap=w*weeklyRate*7700/7;
 // No arbitrary percentage-of-maintenance or fixed 500 kcal ceiling.
 // The planned deficit is bounded by estimated fat-energy contribution,
 // the body-fat-adjusted weekly loss-rate guardrail, and total expenditure.
 const def=Math.max(0,Math.min(theoretical*util,rateCap,tdee));
 const cal=Math.round(tdee-def);
 // Protein and fat are anchored to body weight; carbohydrate fills the
 // remaining calorie budget, so calorie-target changes flow through to carbs.
 const protein=Math.round(w*2),fat=Math.round(w*.8),carbs=Math.max(0,(cal-protein*4-fat*9)/4);
 const limiting=theoretical*util<=rateCap&&theoretical*util<=tdee?'fat-energy estimate':rateCap<=tdee?'weekly loss-rate guardrail':'total daily expenditure';
 return{w,bmr,tdee,todayEstimate,cal,def,protein,fat,carbs,usualSteps,low,high,sessions,bf,activityAverage,todayActivity,theoretical,util,rateCap,weeklyRate,limiting,absSessions};
}
function ensure(){
 const host=$('checkin');if(!host)return false;
 let el=$('fatLossModel');
 if(!el)host.insertAdjacentHTML('afterbegin',`
 <div id="fatLossModel" class="card">
  <div class="section-title"><div><div class="tinycaps">Your daily targets</div><h3 style="margin:3px 0">Daily fuel</h3><div class="muted">Targets use your recent 7-day activity average, not tomorrow’s predicted steps.</div></div><span class="pill live">Active</span></div>
  <div id="flmSummary"></div>
  <div class="flm-divider"></div>
  <div class="section-title"><b>Your usual routine</b><span class="small">Planning estimate only</span></div>
  <div class="flm-settings">
   <div><label>Usual step range — lower end</label><input id="flmStepsLow" class="input" type="number" min="0" max="30000" step="500"></div>
   <div><label>Usual step range — upper end</label><input id="flmStepsHigh" class="input" type="number" min="0" max="30000" step="500"></div>
   <div><label>Gym sessions per week</label><input id="flmSessions" class="input" type="number" min="0" max="7" step="1"></div>
   <div><label>Sedentary maintenance (before extra activity)</label><input id="flmBase" class="input" type="number" min="1000" max="4000" step="25"></div>
   <div><label>Steps already included in maintenance</label><div class="flm-small">Only steps above or below this baseline are adjusted.</div><input id="flmBaseSteps" class="input" type="number" min="0" max="30000" step="500"></div>
   <div style="grid-column:1/-1"><div class="row between"><label for="flmUtil" style="margin:0">Theoretical fat-energy ceiling utilisation</label><b id="flmUtilLabel">100%</b></div><input id="flmUtil" type="range" min="50" max="100" step="5" value="100" style="width:100%;margin-top:8px"><div class="flm-small">100% means the model may use the full theoretical ceiling; the body-fat-adjusted weekly loss-rate guardrail still applies.</div></div>
  </div>
  <div class="row between" style="margin-top:12px;flex-wrap:wrap"><label class="flm-toggle"><input id="flmEnabled" type="checkbox"> Use this calorie target in Lyse</label><button id="flmSave" class="btn" type="button">Save routine</button></div>
  <div class="notice" style="margin-top:12px">Sedentary maintenance starts at about 1,910 kcal/day for your current stats (BMR × 1.2). Steps above 5,000 and logged gym sessions are added separately. Your range sets an 8,000-step planning midpoint (currently 6,000–10,000) and 4 gym sessions per week. Log what actually happened when you can. A selected gym session defaults to 60 minutes if duration is left blank. The target uses a rolling 7-day activity average. The weekly loss-rate guardrail changes continuously with your saved body-fat estimate. The deficit is limited by that guardrail, the theoretical fat-energy estimate, and estimated total daily expenditure. There is no arbitrary 20%-of-maintenance or fixed 500 kcal cap. Protein and fat targets are based on body weight; carbohydrate adjusts to the resulting calorie target. These are planning estimates, not a guarantee of maximum fat loss or muscle retention; monitor weight trend, training performance and recovery. BMR is shown as a reference, not treated as a universal minimum intake.</div>
 </div>`);
 if(!$('flmStyles')){const st=document.createElement('style');st.id='flmStyles';st.textContent=`
 #fatLossModel .flm-divider{height:1px;background:var(--border,#e9edf2);margin:15px 0}
 #fatLossModel .flm-settings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
 #fatLossModel .flm-primary{background:var(--surface-2,#f7f8fa);border:1px solid var(--border,#e9edf2);border-radius:12px;padding:14px}
 #fatLossModel .flm-primary strong{font-size:27px;display:block;margin:4px 0}
 #fatLossModel .flm-small{font-size:11px;color:var(--muted,#667085);line-height:1.45}
 #fatLossModel .flm-macros{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:10px}
 #fatLossModel .flm-macro{background:#f8fafc;border:1px solid #e6eaf0;border-radius:10px;padding:9px;min-width:0}
 #fatLossModel .flm-macro b{display:block;font-size:16px;margin-top:3px}
 #fatLossModel .flm-macro span{font-size:10px;color:#667085}
 #dailyActivityHistory{margin-top:12px}
 #dailyActivityHistory .flm-history-row{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #eef2f7;font-size:12px}
 @media(max-width:420px){#fatLossModel .flm-macros{grid-template-columns:repeat(2,minmax(0,1fr))}}
 `;document.head.appendChild(st)}
 return true;
}
function render(){
 if(!ensure())return;
 const s=S(),m=calc(),d=day(),x=typeof totals==='function'?totals(d):{k:0,p:0,c:0,f:0};
 $('flmStepsLow').value=s.weekly_steps_low??6000;$('flmStepsHigh').value=s.weekly_steps_high??10000;
 $('flmBase').value=s.weekly_base??1910;$('flmBaseSteps').value=s.weekly_baselineSteps??5000;$('flmSessions').value=s.weekly_sessions??4;
 $('flmEnabled').checked=s.fatModelEnabled!==false;$('flmUtil').value=Math.round((s.weekly_util??1)*100);$('flmUtilLabel').textContent=$('flmUtil').value+'%';
 const remaining=(target,used)=>Math.max(0,target-used);
 $('flmSummary').innerHTML=`
 <div class="flm-primary"><span class="flm-small">Calorie target for ${d}</span><strong>${fmt(m.cal)} kcal</strong><div class="flm-small">7-day average maintenance: ${fmt(m.tdee)} kcal · estimated activity-adjusted maintenance today: ${fmt(m.todayEstimate)} kcal · ${fmt(x.k)} kcal eaten · ${fmt(remaining(m.cal,x.k))} kcal remaining</div><div class="flm-small" style="margin-top:5px">Theoretical fat-energy ceiling: ${fmt(m.theoretical)} kcal/day × ${Math.round(m.util*100)}% utilisation. This is an upper-bound estimate, not a daily fat-loss promise.</div><div class="flm-small" style="margin-top:5px">Planned deficit: ${fmt(m.def)} kcal/day · body-fat-adjusted loss-rate guardrail: ${(m.weeklyRate*100).toFixed(2)}% of body weight/week · limiting factor: ${m.limiting}. BMR (${fmt(m.bmr)} kcal) is shown as a reference, not treated as a universal calorie floor.</div><div class="flm-small" style="margin-top:5px">Body-fat estimate used: ${(m.bf*100).toFixed(1)}% · usual steps midpoint: ${fmt(m.usualSteps)} · gym baseline: ${m.sessions} sessions/week · abs logged: ${m.absSessions}/3 this week.</div></div>
 <div class="flm-macros">
  <div class="flm-macro"><span>Protein left</span><b>${n(remaining(m.protein,x.p))} g</b><span>Target ${m.protein} g</span></div>
  <div class="flm-macro"><span>Carbs left</span><b>${n(remaining(m.carbs,x.c))} g</b><span>Target ${n(m.carbs)} g</span></div>
  <div class="flm-macro"><span>Fat left</span><b>${n(remaining(m.fat,x.f))} g</b><span>Target ${m.fat} g</span></div>
  <div class="flm-macro"><span>Calories left</span><b>${fmt(remaining(m.cal,x.k))}</b><span>kcal</span></div>
 </div>`;
 const hist=$('dailyActivityHistory');
 if(hist){
  const dates=Array.from({length:7},(_,i)=>shiftDay(d,i-6));
  hist.innerHTML='<b>Recent activity & body-fat estimates</b>'+dates.map(date=>{const a=state.activities?.[date]||{},parts=[];if(a.workout&&a.workout!=='Rest')parts.push(a.workout);if(a.abs)parts.push('Abs');if(a.steps!==null&&a.steps!==undefined&&a.steps!=='')parts.push(fmt(a.steps)+' steps');if(a.workoutIntensity||a.intensity)parts.push(a.workoutIntensity||a.intensity);if(state.bodyFatEstimates?.[date])parts.push('BF '+Number(state.bodyFatEstimates[date]).toFixed(1)+'%');return '<div class="flm-history-row"><span>'+new Date(date+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})+'</span><b>'+(parts.join(' · ')||'No activity saved')+'</b></div>'}).join('');
 }
 $('flmUtil').oninput=()=>{$('flmUtilLabel').textContent=$('flmUtil').value+'%'};
 $('flmSave').onclick=()=>{
  const low=+$('flmStepsLow').value,high=+$('flmStepsHigh').value,base=+$('flmBase').value,bs=+$('flmBaseSteps').value,sessions=+$('flmSessions').value;
  if(!(low>=0&&low<=30000)||!(high>=low&&high<=30000)||!(base>=1000&&base<=4000)||!(bs>=0&&bs<=30000)||!(sessions>=0&&sessions<=7)){alert('Check the routine values and try again.');return}
  s.weekly_steps_low=low;s.weekly_steps_high=high;s.weekly_steps=(low+high)/2;s.weekly_base=base;s.weekly_baselineSteps=bs;s.weekly_sessions=sessions;s.weekly_util=+$('flmUtil').value/100;s.fatModelEnabled=$('flmEnabled').checked;save();renderAll();
 };
}
function install(){
 if(typeof state==='undefined'||!state||typeof target!=='function'||typeof renderTargets!=='function')return false;
 if(window.__lyseDailyPlanInstalled)return true;window.__lyseDailyPlanInstalled=true;
 const oldTarget=target;
 target=function(){const t=oldTarget(),m=calc();if(S().fatModelEnabled===false)return t;const def=Math.max(0,m.tdee-m.cal),dl=def/7700;return{...t,maint:m.tdee,cal:m.cal,def,dailyLoss:dl,weeklyDef:def*7,weeklyLoss:dl*7,pro:m.protein,fat:m.fat,carb:m.carbs,raw:m.cal,st:'7-DAY ACTIVITY AVERAGE ACTIVE',weeklyModel:m}};
 renderTargets=function(){render()};
 const oldToday=renderToday;renderToday=function(){oldToday.apply(this,arguments);render()};
 render();return true;
}
if(!install()){let tries=0;const timer=setInterval(()=>{if(install()||++tries>180)clearInterval(timer)},100)}
})();
