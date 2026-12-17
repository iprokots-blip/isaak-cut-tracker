/* Lyse daily activity log + simple weekly calorie plan. */
(function(){
'use strict';
const $=id=>document.getElementById(id),K=69.3;
const fmt=v=>Math.round(Number(v)||0).toLocaleString('en-AU');
const n=(v,d=0)=>Math.round((Number(v)||0)*10**d)/10**d;
const S=()=>state.settings||(state.settings={});
const day=()=>state.selectedDate||(typeof melToday==='function'?melToday():new Date().toISOString().slice(0,10));
const wt=d=>typeof weight==='function'?Number(weight(d))||Number(S().startWeight)||65:Number(S().startWeight)||65;
function calc(){
 const s=S();if(!s._fatModelUtilSet){s.weekly_util=1;s._fatModelUtilSet=true;}const d=day(),w=wt(d);const bfRows=Object.entries(state.bodyFatEstimates||{}).filter(([date,v])=>date<=d&&Number(v)>0).sort((a,b)=>a[0].localeCompare(b[0]));const bf=Math.max(.03,Math.min(.65,bfRows.length?Number(bfRows[bfRows.length-1][1])/100:Number(s.fatModelBodyFat??s.bodyFat)||.19));
 const lean=w*(1-bf),mif=10*w+6.25*(Number(s.heightCm)||169)-5*(Number(s.age)||21)+5;
 const bmr=(370+21.6*lean+mif)/2;
 const base=Number(s.weekly_base)||2000,baseSteps=Number(s.weekly_baselineSteps)||5000,steps=Number(s.weekly_steps)||8000;
 const stepRate=w*(Number(s.strideM)||.78)/1000*.5;
 const sessions=Math.max(0,Math.min(7,Number(s.weekly_sessions)||4));
 const stepAdj=(steps-baseSteps)*stepRate;
 const plannedTdee=base+stepAdj+sessions*190/7;
 const a=state.activities?.[d];let tdee=plannedTdee,activityMode="Planned weekly baseline";
 if(a&&typeof a==="object"){const actualSteps=Math.max(0,Number(a.steps)||0),actualStepAdj=(actualSteps-baseSteps)*stepRate;const metMap={Light:3.5,Moderate:5,Hard:6.5,"Very Hard":8};const mins=Math.max(0,Number(a.minutes)||0),workout=a.workout&&a.workout!=="Rest"&&mins>0?Math.max(0,((metMap[a.intensity]||5)-1)*3.5*w/200*mins):0;let workExtra=0;const work=typeof window.workEstimate==="function"?window.workEstimate(d):null;if(work?.active){workExtra=a.workStepsOverlap!==false?Math.max(0,(Number(work.mid)||0)-actualSteps*stepRate):Number(work.mid)||0;}tdee=base+actualStepAdj+workout+workExtra;activityMode="Actual saved activity";}
 const theoretical=w*bf*K,def=Math.min(theoretical*(Math.max(0,Math.min(1,Number(s.weekly_util??1)))),Math.max(0,tdee-bmr));
 const cal=Math.max(bmr,tdee-def),protein=Math.round(w*2),fat=Math.round(w*.8),carbs=Math.max(0,(cal-protein*4-fat*9)/4);
 return{w,bmr,tdee,plannedTdee,cal,def,protein,fat,carbs,steps,sessions,bf,activityMode};
}
function ensure(){
 const host=$('checkin');if(!host)return false;
 let el=$('fatLossModel');
 if(!el)host.insertAdjacentHTML('afterbegin',`
 <div id="fatLossModel" class="card">
  <div class="section-title"><div><div class="tinycaps">Your daily targets</div><h3 style="margin:3px 0">Daily fuel</h3><div class="muted">Your base target is planned around your usual week. Daily check-ins are saved separately.</div></div><span class="pill live">Active</span></div>
  <div id="flmSummary"></div>
  <div class="flm-divider"></div>
  <div class="section-title"><b>Planned weekly baseline</b><span class="small">Used until you save a daily check-in</span></div>
  <div class="flm-settings">
   <div><label>Planned steps per day</label><input id="flmSteps" class="input" type="number" min="1000" max="30000" step="500"></div>
   <div><label>Maintenance before extra activity</label><input id="flmBase" class="input" type="number" min="1000" max="4000" step="25"></div>
   <div><label>Steps already included in maintenance</label><div class="flm-small">If your 2,000 kcal baseline already assumes 5,000 steps, leave this at 5,000. Only steps above or below this are adjusted.</div><input id="flmBaseSteps" class="input" type="number" min="0" max="30000" step="500"></div>
   <div><label>Gym sessions per week</label><input id="flmSessions" class="input" type="number" min="0" max="7" step="1"></div>
   <div style="grid-column:1/-1"><div class="row between"><label for="flmUtil" style="margin:0">Fat-loss model utilisation</label><b id="flmUtilLabel">100%</b></div><input id="flmUtil" type="range" min="50" max="100" step="5" value="100" style="width:100%;margin-top:8px"><div class="flm-small">Set to 100% as requested. This controls how much of the modelled fat-energy ceiling is used in the calorie calculation.</div></div>
  </div>
  <div class="row between" style="margin-top:12px;flex-wrap:wrap"><label class="flm-toggle"><input id="flmEnabled" type="checkbox"> Use this calorie target in Lyse</label><button id="flmSave" class="btn" type="button">Save baseline</button></div>
  <div class="notice" style="margin-top:12px">How it works: planned steps and average gym sessions set your default target. Once you save a check-in, that date switches to your actual steps, workout and work shift. A lower-activity day gets a lower target; a higher-activity day gets a higher target. It does not carry missed steps or calories into tomorrow.</div>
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
 $('flmSteps').value=s.weekly_steps??8000;$('flmBase').value=s.weekly_base??2000;$('flmBaseSteps').value=s.weekly_baselineSteps??5000;$('flmSessions').value=s.weekly_sessions??4;$('flmEnabled').checked=s.fatModelEnabled!==false;$('flmUtil').value=Math.round((s.weekly_util??1)*100);$('flmUtilLabel').textContent=$('flmUtil').value+'%';
 const remaining=(target,used)=>Math.max(0,target-used);
 $('flmSummary').innerHTML=`
 <div class="flm-primary"><span class="flm-small">Calorie target for ${d}</span><strong>${fmt(m.cal)} kcal</strong><div class="flm-small">${m.activityMode} · ${fmt(m.tdee)} kcal estimated maintenance · ${fmt(x.k)} kcal eaten · ${fmt(remaining(m.cal,x.k))} kcal remaining</div><div class="flm-small" style="margin-top:5px">${m.activityMode==="Actual saved activity"?"This target uses the activity saved for this date.":"This is your planned target until you save this date’s actual activity."}</div><div class="flm-small" style="margin-top:5px">Body-fat estimate used: ${(m.bf*100).toFixed(1)}%</div></div>
 <div class="flm-macros">
  <div class="flm-macro"><span>Protein left</span><b>${n(remaining(m.protein,x.p))} g</b><span>Target ${m.protein} g</span></div>
  <div class="flm-macro"><span>Carbs left</span><b>${n(remaining(m.carbs,x.c))} g</b><span>Target ${n(m.carbs)} g</span></div>
  <div class="flm-macro"><span>Fat left</span><b>${n(remaining(m.fat,x.f))} g</b><span>Target ${m.fat} g</span></div>
  <div class="flm-macro"><span>Calories left</span><b>${fmt(remaining(m.cal,x.k))}</b><span>kcal</span></div>
 </div>`;
 const hist=$('dailyActivityHistory');
 if(hist){
  const dates=Array.from({length:7},(_,i)=>{const dt=new Date(d+'T12:00:00');dt.setDate(dt.getDate()-i);return dt.toISOString().slice(0,10)}).reverse();
  hist.innerHTML='<b>Recent activity & body-fat estimates</b>'+dates.map(date=>{const a=state.activities?.[date]||{},parts=[];if(a.workout&&a.workout!=='Rest')parts.push(a.workout);if(a.abs)parts.push('Abs');if(a.steps)parts.push(fmt(a.steps)+' steps');if(a.workoutIntensity||a.intensity)parts.push(a.workoutIntensity||a.intensity);if(state.bodyFatEstimates?.[date])parts.push('BF '+Number(state.bodyFatEstimates[date]).toFixed(1)+'%');return '<div class="flm-history-row"><span>'+new Date(date+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})+'</span><b>'+(parts.join(' · ')||'No activity saved')+'</b></div>'}).join('');
 }
 $('flmUtil').oninput=()=>{$('flmUtilLabel').textContent=$('flmUtil').value+'%'};
 $('flmSave').onclick=()=>{
  const steps=+$('flmSteps').value,base=+$('flmBase').value,bs=+$('flmBaseSteps').value,sessions=+$('flmSessions').value;
  if(!(steps>=1000&&steps<=30000)||!(base>=1000&&base<=4000)||!(bs>=0&&bs<=30000)||!(sessions>=0&&sessions<=7)){alert('Check the baseline values and try again.');return}
  s.weekly_steps=steps;s.weekly_base=base;s.weekly_baselineSteps=bs;s.weekly_sessions=sessions;s.weekly_util=+$('flmUtil').value/100;s.fatModelEnabled=$('flmEnabled').checked;save();renderAll();
 };
}
function install(){
 if(typeof state==='undefined'||!state||typeof target!=='function'||typeof renderTargets!=='function')return false;
 if(window.__lyseDailyPlanInstalled)return true;window.__lyseDailyPlanInstalled=true;
 const oldTarget=target;
 target=function(){const t=oldTarget(),m=calc();if(S().fatModelEnabled===false)return t;const def=Math.max(0,m.tdee-m.cal),dl=def/7700;return{...t,maint:m.tdee,cal:m.cal,def,dailyLoss:dl,weeklyDef:def*7,weeklyLoss:dl*7,pro:m.protein,fat:m.fat,carb:m.carbs,raw:m.cal,st:'DAILY ACTIVITY PLAN ACTIVE',weeklyModel:m}};
 renderTargets=function(){render()};
 const oldToday=renderToday;renderToday=function(){oldToday.apply(this,arguments);render()};
 render();return true;
}
if(!install()){let tries=0;const timer=setInterval(()=>{if(install()||++tries>180)clearInterval(timer)},100)}
})();