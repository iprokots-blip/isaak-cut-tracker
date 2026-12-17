/* Lyse Fat Loss Intelligence — activity-aware targets + Alpert fat-store model.
   The 69.3 kcal/kg/day coefficient is a theoretical estimate, not a validated safe deficit or muscle-retention guarantee. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id), COEFFICIENT=69.3;
  const fmt=v=>Math.round(Number(v)||0).toLocaleString('en-AU');
  const round=(v,d=1)=>Math.round((Number(v)||0)*10**d)/10**d;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const settings=()=>state.settings||(state.settings={});
  const selectedDate=()=>state.selectedDate||(typeof melToday==='function'?melToday():new Date().toISOString().slice(0,10));
  const hasActivity=d=>Object.prototype.hasOwnProperty.call(state.activities||{},d);
  const hasFood=d=>(state.logs||[]).some(x=>x.date===d);
  const getWeight=d=>typeof weight==='function'?Number(weight(d))||Number(settings().startWeight)||65:Number(settings().startWeight)||65;

  function estimate(d){
    const s=settings(),w=getWeight(d),bf=Math.max(.03,Math.min(.65,Number(s.fatModelBodyFat??s.bodyFat)||.19));
    const fatMass=w*bf,ceiling=fatMass*COEFFICIENT;
    const baseline=Math.max(1000,Number(s.fatModelBaselineMaintenance)||2000);
    const baselineSteps=Math.max(0,Number(s.fatModelBaselineSteps??5000));
    const stride=Math.max(.3,Math.min(1.2,Number(s.strideM)||.78));
    const baselineStepBurn=w*baselineSteps*stride/1000*.5;
    const recorded=hasActivity(d);
    let activity={totalLow:0,totalHigh:0,steps:0,workout:'',mins:0,stepLow:0,stepHigh:0,workoutLow:0,workoutHigh:0};
    if(typeof activityEstimate==='function') activity=activityEstimate(d)||activity;
    const activityMid=((Number(activity.totalLow)||0)+(Number(activity.totalHigh)||0))/2;
    const adjustment=recorded?activityMid-baselineStepBurn:0;
    const tdee=baseline+adjustment;
    const age=Number(s.age)||21,height=Number(s.heightCm)||169;
    const mif=s.sex==='Female'?10*w+6.25*height-5*age-161:10*w+6.25*height-5*age+5;
    const lean=w-fatMass,katch=370+21.6*lean,bmr=(mif+katch)/2;
    const utilisation=Math.max(.25,Math.min(1,Number(s.fatModelUtilisation)||.65));
    const requestedDeficit=ceiling*utilisation;
    const availableAboveBmr=Math.max(0,tdee-bmr);
    const appliedDeficit=Math.min(requestedDeficit,availableAboveBmr);
    const calorieTarget=Math.max(bmr,tdee-appliedDeficit);
    const protein=Math.max(0,Number(settings().manualTargets?.protein)||w*2.0);
    const fat=Math.max(0,Number(settings().manualTargets?.fat)||w*.8);
    const carbs=Math.max(0,(calorieTarget-protein*4-fat*9)/4);
    return{date:d,w,bf,fatMass,ceiling,baseline,baselineSteps,baselineStepBurn,recorded,activity,activityMid,adjustment,tdee,bmr,utilisation,requestedDeficit,appliedDeficit,calorieTarget,protein,fat,carbs,limited:requestedDeficit>availableAboveBmr};
  }

  const originalTarget=target;
  target=function(){
    const base=originalTarget.apply(this,arguments);
    const s=settings(),d=selectedDate(),m=estimate(d);
    if(s.fatModelEnabled===false)return base;
    const def=Math.max(0,m.tdee-m.calorieTarget),dailyLoss=def/7700,weeklyDef=def*7,weeklyLoss=dailyLoss*7,monthDays=365/12;
    return{...base,w:m.w,maint:m.tdee,bmr:m.bmr,cal:m.calorieTarget,def,dailyLoss,weeklyDef,weeklyLoss,monthlyDef:def*monthDays,monthlyLoss:dailyLoss*monthDays,pro:m.protein,fat:m.fat,carb:m.carbs,fatModel:m,raw:m.calorieTarget,st:m.limited?'MODEL CEILING LIMITED BY BMR ESTIMATE':'MODEL-BASED TARGET ACTIVE'};
  };

  function addStyles(){
    if($('fatLossModelStyles'))return;
    const style=document.createElement('style');style.id='fatLossModelStyles';
    style.textContent=`
      #fatLossModel .flm-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
      #fatLossModel .flm-eyebrow{font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#667085}
      #fatLossModel .flm-lead{font-size:13px;color:#667085;margin-top:4px;line-height:1.5}
      #fatLossModel .flm-hero{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px;margin-top:14px}
      #fatLossModel .flm-primary{background:#f8fafc;border:1px solid #e6eaf0;border-radius:14px;padding:14px;min-width:0}
      #fatLossModel .flm-primary strong{display:block;font-size:30px;line-height:1.15;letter-spacing:-.04em;margin:5px 0}
      #fatLossModel .flm-primary .small{line-height:1.45}
      #fatLossModel .flm-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      #fatLossModel .flm-settings{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
      #fatLossModel .flm-settings label{margin-top:0}
      #fatLossModel .flm-toggle{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:#344054}
      #fatLossModel .flm-toggle input{width:17px;height:17px;accent-color:#0b1630}
      #fatLossModel .flm-divider{height:1px;background:#eef2f7;margin:15px 0}
      #fatLossModel .flm-day{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid #eef2f7;font-size:12px}
      #fatLossModel .flm-day b{font-size:12px}
      #fatLossModel .flm-foot{font-size:11px;line-height:1.5;color:#667085}
      @media(max-width:720px){
        #fatLossModel .flm-hero{grid-template-columns:1fr}
        #fatLossModel .flm-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
        #fatLossModel .flm-settings{grid-template-columns:repeat(2,minmax(0,1fr))}
        #fatLossModel .flm-primary strong{font-size:27px}
      }
      @media(max-width:380px){#fatLossModel .flm-day{grid-template-columns:minmax(0,1fr) auto}#fatLossModel .flm-day span:last-child{grid-column:1/-1}}
      #checkin .card h3{margin-bottom:6px}
      #checkin .card .muted{line-height:1.45}
      #checkinDate{font-size:16px}
      #targetControls #mcal{background:#f8fafc}
    `;
    document.head.appendChild(style);
  }

  function ensureCard(){
    const host=$('targets');if(!host)return false;
    if(!$('fatLossModel')){
      host.insertAdjacentHTML('afterbegin',`
        <div id="fatLossModel" class="card">
          <div class="flm-head">
            <div><div class="flm-eyebrow">Experimental energy model</div><h3 style="margin:3px 0 0">Fat Loss Intelligence</h3><div class="flm-lead">An activity-aware calorie target informed by estimated fat mass.</div></div>
            <span id="flmStatus" class="pill">Model active</span>
          </div>
          <div id="flmDaily"></div>
          <div class="flm-divider"></div>
          <div class="section-title"><div><b>Model settings</b><div class="small">Change these assumptions, then save.</div></div></div>
          <div class="flm-settings" style="margin-top:9px">
            <div><label for="flmBf">Estimated body fat (%)</label><input id="flmBf" class="input" type="number" min="3" max="65" step=".5"></div>
            <div><label for="flmBase">Baseline maintenance (kcal)</label><input id="flmBase" class="input" type="number" min="1000" max="4000" step="25"></div>
            <div><label for="flmSteps">Steps included in baseline</label><input id="flmSteps" class="input" type="number" min="0" max="30000" step="500"></div>
            <div><label for="flmUse">Model utilisation (%)</label><input id="flmUse" class="input" type="number" min="25" max="100" step="5"></div>
          </div>
          <div class="row between" style="margin-top:10px;flex-wrap:wrap">
            <label class="flm-toggle"><input id="flmEnabled" type="checkbox"> Use model to set calorie targets</label>
            <button id="flmSave" class="btn" type="button">Save model settings</button>
          </div>
          <div class="flm-divider"></div>
          <div class="section-title"><div><b>Rolling 7-day activity & intake</b><div class="small">Averages include days with food entries; unlogged days are not treated as zero intake.</div></div></div>
          <div id="flmWeekly"></div>
          <div class="flm-divider"></div>
          <div class="notice warn"><b>Important limitation:</b> 69.3 kcal per kg of stored fat per day is a theoretical energy-transfer estimate. It is not a validated safe-deficit limit, and it cannot guarantee muscle retention. The utilisation setting is an experimental assumption, not a clinically established percentage. Calorie targets are also prevented from falling below the app's estimated BMR.</div>
          <div class="flm-foot" style="margin-top:8px">Daily expenditure is estimated from your baseline maintenance plus recorded activity above or below the baseline step count. Step, workout and work estimates are approximate and may be inaccurate.</div>
        </div>`);
    }
    return true;
  }

  function renderDaily(m){
    const status=settings().fatModelEnabled===false?'Model off · existing target system':'Model active · calorie target linked';
    $('flmStatus').textContent=settings().fatModelEnabled===false?'Model off':'Model active';
    $('flmStatus').className='pill '+(settings().fatModelEnabled===false?'':'live');
    const adjustment=m.recorded?(m.adjustment>=0?'+':'')+fmt(m.adjustment):'Baseline day assumed';
    const cap=m.limited?'BMR floor is limiting the requested deficit':'Requested model deficit applied';
    $('flmDaily').innerHTML=`
      <div class="flm-hero">
        <div class="flm-primary">
          <div class="flm-eyebrow">Theoretical fat-store energy transfer</div>
          <strong>${fmt(m.ceiling)} kcal/day</strong>
          <div class="small">${round(m.fatMass,2)} kg estimated fat mass × 69.3 kcal/kg/day</div>
        </div>
        <div class="flm-primary">
          <div class="flm-eyebrow">Your model-based calorie target</div>
          <strong>${settings().fatModelEnabled===false?'Not applied':fmt(m.calorieTarget)+' kcal'}</strong>
          <div class="small">${settings().fatModelEnabled===false?'Turn on model targets to apply this estimate':fmt(m.tdee)+' kcal estimated expenditure − '+fmt(m.appliedDeficit)+' kcal planned deficit'}</div>
        </div>
      </div>
      <div class="flm-metrics" style="margin-top:10px">
        <div class="stat"><span>Estimated fat mass</span><b>${round(m.fatMass,2)} kg</b><div class="small">${round(m.bf*100,1)}% of ${round(m.w,1)} kg</div></div>
        <div class="stat"><span>Estimated expenditure</span><b>${fmt(m.tdee)} kcal</b><div class="small">${esc(adjustment)} kcal activity adjustment</div></div>
        <div class="stat"><span>Planned deficit</span><b>${fmt(m.appliedDeficit)} kcal</b><div class="small">${round(m.utilisation*100,0)}% of theoretical ceiling</div></div>
        <div class="stat"><span>Estimated BMR</span><b>${fmt(m.bmr)} kcal</b><div class="small">Calculation floor used by this model</div></div>
        <div class="stat"><span>Steps recorded</span><b>${fmt(m.activity.steps||0)}</b><div class="small">${m.recorded?'From selected-day check-in':'No check-in; baseline assumed'}</div></div>
        <div class="stat"><span>Activity adjustment</span><b>${esc(adjustment)}</b><div class="small">${esc(cap)}</div></div>
      </div>
      <div class="small" style="margin-top:9px">${esc(status)}. Selected date: <b>${typeof prettyDate==='function'?prettyDate(m.date):m.date}</b>. Change the date in Today or Check-in to inspect another day.</div>`;
  }

  function renderWeekly(end){
    const days=[];for(let i=6;i>=0;i--){const d=typeof addMel==='function'?addMel(end,-i):add(end,-i);const m=estimate(d),intake=typeof totals==='function'?totals(d).k:0,logged=hasFood(d);days.push({...m,intake,logged,deficit:logged?m.tdee-intake:null})}
    const valid=days.filter(x=>x.logged),avg=(key)=>valid.length?valid.reduce((a,x)=>a+x[key],0)/valid.length:0;
    const html=`
      <div class="flm-metrics" style="margin-top:10px">
        <div class="stat"><span>Food-logged days</span><b>${valid.length}/7</b></div>
        <div class="stat"><span>Average intake</span><b>${valid.length?fmt(avg('intake'))+' kcal':'—'}</b></div>
        <div class="stat"><span>Average estimated deficit</span><b>${valid.length?fmt(avg('deficit'))+' kcal':'—'}</b></div>
        <div class="stat"><span>Average expenditure</span><b>${valid.length?fmt(avg('tdee'))+' kcal':'—'}</b></div>
        <div class="stat"><span>Average model ceiling</span><b>${valid.length?fmt(avg('ceiling'))+' kcal':'—'}</b></div>
        <div class="stat"><span>Average target</span><b>${valid.length?fmt(avg('calorieTarget'))+' kcal':'—'}</b></div>
      </div>
      <div style="margin-top:12px">
        ${days.map(x=>`<div class="flm-day"><span><b>${typeof prettyDate==='function'?prettyDate(x.date):x.date}</b><span class="small"> · ${x.logged?'Food logged':'No food log'}</span></span><span>${x.logged?fmt(x.intake)+' kcal in':'—'}</span><span>${x.logged?(x.deficit>=0?fmt(x.deficit)+' kcal deficit':fmt(Math.abs(x.deficit))+' kcal surplus'):'—'}</span></div>`).join('')}
      </div>`;
    $('flmWeekly').innerHTML=html;
  }

  function render(){
    if(!ensureCard())return;
    addStyles();
    const s=settings(),d=selectedDate();
    if(s.fatModelBodyFat==null)s.fatModelBodyFat=Number(s.bodyFat)||.19;
    if(s.fatModelBaselineMaintenance==null)s.fatModelBaselineMaintenance=2000;
    if(s.fatModelBaselineSteps==null)s.fatModelBaselineSteps=5000;
    if(s.fatModelUtilisation==null)s.fatModelUtilisation=.65;
    if(s.fatModelEnabled==null)s.fatModelEnabled=true;
    const m=estimate(d);
    $('flmBf').value=round(m.bf*100,1);$('flmBase').value=round(m.baseline,0);
    $('flmSteps').value=round(m.baselineSteps,0);$('flmUse').value=round(m.utilisation*100,0);
    $('flmEnabled').checked=s.fatModelEnabled!==false;
    renderDaily(m);renderWeekly(d);
    const calories=$('mcal');
    if(calories){calories.disabled=s.fatModelEnabled!==false;calories.title=calories.disabled?'Calorie target is calculated by Fat Loss Intelligence':'Manual calorie targets are controlled by the target editor';}
    const checkDate=$('checkinDate');if(checkDate)checkDate.value=d;
  }

  function saveSettings(){
    const s=settings(),bf=Number($('flmBf').value),base=Number($('flmBase').value),steps=Number($('flmSteps').value),use=Number($('flmUse').value);
    if(!(bf>=3&&bf<=65)||!(base>=1000&&base<=4000)||!(steps>=0&&steps<=30000)||!(use>=25&&use<=100)){alert('Enter valid model settings.');return}
    s.fatModelBodyFat=bf/100;s.bodyFat=bf/100;s.fatModelBaselineMaintenance=base;s.fatModelBaselineSteps=steps;s.fatModelUtilisation=use/100;s.fatModelEnabled=$('flmEnabled').checked;
    save();renderAll();
  }

  function install(){
    if(typeof state==='undefined'||!state||typeof target!=='function'||typeof renderTargets!=='function'||typeof activityEstimate!=='function'||typeof totals!=='function')return false;
    if(window.__lyseFatLossModelV2)return true;
    window.__lyseFatLossModelV2=true;
    const baseRenderTargets=renderTargets;
    renderTargets=function(){baseRenderTargets.apply(this,arguments);render()};
    const baseRenderToday=renderToday;
    renderToday=function(){baseRenderToday.apply(this,arguments);const d=selectedDate();if($('checkinDate'))$('checkinDate').value=d};
    $('flmSave')?.addEventListener('click',saveSettings);
    $('checkinDate')?.addEventListener('change',e=>{if(!e.target.value)return;state.selectedDate=e.target.value;if($('date'))$('date').value=e.target.value;save();renderAll()});
    render();
    return true;
  }

  if(!install()){let tries=0;const timer=setInterval(()=>{tries++;if(install()||tries>180)clearInterval(timer)},100)}
})();