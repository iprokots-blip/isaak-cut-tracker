/* Lyse fat-loss model: Alpert fat-store energy-transfer estimate + activity-aware daily deficit log.
   This is an educational model, not a safe-deficit prescription or a muscle-loss predictor. */
(function installFatLossModel(){
  const $=id=>document.getElementById(id);
  const n=(v,d=0)=>{const x=Number(v);return Number.isFinite(x)?Math.round(x*10**d)/10**d:0};
  const fmt=v=>Math.round(v).toLocaleString('en-AU');
  const safeDate=()=>state?.selectedDate||melToday();
  const getSettings=()=>state.settings||(state.settings={});
  const COEFFICIENT=69.3;

  function modelFor(date){
    const s=getSettings(),a=state.activities?.[date]||{},w=weight(date);
    const bf=Math.min(.65,Math.max(.03,Number(s.fatModelBodyFat)||.19));
    const fatMass=w*bf,ceiling=fatMass*COEFFICIENT;
    const baseline=Number(s.fatModelBaselineMaintenance)||2000;
    const baselineSteps=Math.max(0,Number(s.fatModelBaselineSteps)||5000);
    const stride=Number(s.strideM)||.78;
    const baselineStepBurn=w*(baselineSteps*stride/1000)*.5;
    const hasActivity=Object.prototype.hasOwnProperty.call(state.activities||{},date);
    let activity=null,tdee=null,deficit=null,intake=null;
    if(typeof activityEstimate==='function'){
      activity=activityEstimate(date);
      if(hasActivity){
        const activityMid=((Number(activity.totalLow)||0)+(Number(activity.totalHigh)||0))/2;
        tdee=baseline+activityMid-baselineStepBurn;
        intake=totals(date).k;
        deficit=tdee-intake;
      }
    }
    return{date,w,bf,fatMass,ceiling,baseline,baselineSteps,baselineStepBurn,hasActivity,activity,tdee,intake,deficit,complete:!!a.fatModelComplete};
  }

  function dayHtml(m){
    const activity=m.activity||{};
    const intakeKnown=m.hasActivity;
    const complete=m.complete;
    const status=!intakeKnown?'Add a check-in to estimate today’s expenditure.':!complete?'Mark the day complete once all food and activity are logged.':'Included in your rolling average.';
    const deficit=m.deficit;
    const gap=deficit==null?null:m.ceiling-deficit;
    return `
      <div class="grid g3" style="margin-top:10px">
        <div class="stat"><span>Estimated fat mass</span><b>${n(m.fatMass,2)} kg</b><div class="small">${n(m.w,1)} kg × ${n(m.bf*100,1)}% BF</div></div>
        <div class="stat"><span>Alpert model estimate</span><b>${fmt(m.ceiling)} kcal/day</b><div class="small">Fat mass × 69.3</div></div>
        <div class="stat"><span>Estimated daily TDEE</span><b>${m.tdee==null?'—':fmt(m.tdee)+' kcal'}</b><div class="small">${m.hasActivity?'Baseline + activity adjustment':'Needs activity check-in'}</div></div>
      </div>
      <div class="grid g2" style="margin-top:10px">
        <div class="stat"><span>Food logged</span><b>${m.intake==null?'—':fmt(m.intake)+' kcal'}</b><div class="small">${m.intake==null?'No activity check-in saved':(totals(m.date).k?'From today’s food log':'No calories currently logged')}</div></div>
        <div class="stat"><span>Estimated actual deficit</span><b>${deficit==null?'—':(deficit>=0?fmt(deficit):'+'+fmt(Math.abs(deficit)))+' kcal'}</b><div class="small">${deficit==null?'TDEE minus logged intake':deficit<0?'Estimated surplus':gap>=0?fmt(gap)+' kcal below model estimate':fmt(Math.abs(gap))+' kcal above model estimate'}</div></div>
      </div>
      <div class="notice warn" style="margin-top:10px"><b>Important:</b> 69.3 kcal/kg fat/day is a theoretical fat-store energy-transfer estimate from a model. It is not a proven safe calorie-deficit limit, a target to eat up to, or a guarantee against muscle loss.</div>
      <div class="row between" style="margin-top:10px;flex-wrap:wrap">
        <div class="small">${status}</div>
        <button id="fatModelComplete" class="btn ${complete?'alt':''}" type="button">${complete?'Undo day complete':'Mark day complete'}</button>
      </div>`;
  }

  function weeklyHtml(endDate){
    const days=[];
    for(let i=6;i>=0;i--)days.push(modelFor(addMel(endDate,-i)));
    const complete=days.filter(x=>x.complete&&x.deficit!=null);
    const totalDef=complete.reduce((a,x)=>a+x.deficit,0);
    const totalCeiling=complete.reduce((a,x)=>a+x.ceiling,0);
    const avgDef=complete.length?totalDef/complete.length:0;
    const avgCeiling=complete.length?totalCeiling/complete.length:0;
    const avgIntake=complete.length?complete.reduce((a,x)=>a+x.intake,0)/complete.length:0;
    const rows=days.map(x=>{
      const label=prettyDate(x.date);
      const mark=x.complete?'✓':'—';
      return `<div class="foodrow"><span>${label} · ${mark}</span><b>${x.deficit==null?'—':fmt(x.deficit)+' kcal'}</b></div>`;
    }).join('');
    return `
      <div class="grid g3" style="margin-top:10px">
        <div class="stat"><span>Completed days</span><b>${complete.length}/7</b></div>
        <div class="stat"><span>Average deficit</span><b>${complete.length?fmt(avgDef)+' kcal/day':'—'}</b></div>
        <div class="stat"><span>Average model estimate</span><b>${complete.length?fmt(avgCeiling)+' kcal/day':'—'}</b></div>
      </div>
      <div class="grid g2" style="margin-top:10px">
        <div class="stat"><span>Average logged intake</span><b>${complete.length?fmt(avgIntake)+' kcal/day':'—'}</b></div>
        <div class="stat"><span>Total estimated deficit</span><b>${complete.length?fmt(totalDef)+' kcal':'—'}</b></div>
      </div>
      <div style="margin-top:10px"><b>7-day record</b>${rows}</div>
      <div class="small" style="margin-top:8px">Only days explicitly marked complete are included. This prevents missing food logs from being treated as zero-calorie days.</div>`;
  }

  function ensureUI(){
    if(!$('fatLossModel')){
      const host=$('targets');
      if(!host)return false;
      host.insertAdjacentHTML('beforeend',`
        <div id="fatLossModel" class="card">
          <div class="section-title"><div><div class="tinycaps">Experimental model</div><h3 style="margin:3px 0">Fat-loss intelligence</h3><div class="muted">Daily fat-store estimate, activity-adjusted deficit and rolling 7-day tracking.</div></div><span class="pill">Alpert model</span></div>
          <div class="grid g3" style="margin-top:8px">
            <div><label>Body-fat estimate (%)</label><input id="fatModelBf" class="input" type="number" min="3" max="65" step=".5"></div>
            <div><label>Low-activity maintenance (kcal)</label><input id="fatModelBase" class="input" type="number" min="1000" max="4000" step="25"></div>
            <div><label>Baseline steps included</label><input id="fatModelSteps" class="input" type="number" min="0" max="30000" step="500"></div>
          </div>
          <div class="small" style="margin-top:7px">Baseline maintenance is treated as your low-activity day at the baseline step count. Steps above or below that baseline adjust the estimate; logged workouts and work shifts are added separately where recorded.</div>
          <button id="saveFatModelSettings" class="btn" type="button" style="margin-top:10px">Save model settings</button>
          <div class="divider" style="height:1px;background:#eef2f7;margin:14px 0"></div>
          <div class="row between"><div><b>Daily calculation</b><div class="small">Uses the date selected in Today.</div></div><span id="fatModelDate" class="pill"></span></div>
          <div id="fatModelDaily"></div>
          <div class="divider" style="height:1px;background:#eef2f7;margin:14px 0"></div>
          <div><b>Rolling 7-day view</b><div class="small">The selected date is the final day of this window.</div></div>
          <div id="fatModelWeekly"></div>
        </div>`);
    }
    return true;
  }

  function render(){
    if(!ensureUI())return;
    const s=getSettings(),d=safeDate();
    if(s.fatModelBodyFat==null)s.fatModelBodyFat=.19;
    if(s.fatModelBaselineMaintenance==null)s.fatModelBaselineMaintenance=2000;
    if(s.fatModelBaselineSteps==null)s.fatModelBaselineSteps=5000;
    $('fatModelBf').value=n(s.fatModelBodyFat*100,1);
    $('fatModelBase').value=n(s.fatModelBaselineMaintenance);
    $('fatModelSteps').value=n(s.fatModelBaselineSteps);
    $('fatModelDate').textContent=prettyDate(d);
    const m=modelFor(d);
    $('fatModelDaily').innerHTML=dayHtml(m);
    $('fatModelWeekly').innerHTML=weeklyHtml(d);
    $('fatModelComplete').onclick=()=>{
      if(!state.activities?.[d]){alert('Save the day’s Check-in first so steps and training are recorded.');return;}
      if(!state.activities[d].fatModelComplete&&totals(d).k===0&&!confirm('No food calories are logged for this date. Mark it complete only if that is accurate. Continue?'))return;
      state.activities[d].fatModelComplete=!state.activities[d].fatModelComplete;
      save();renderAll();
    };
    $('saveFatModelSettings').onclick=()=>{
      const bf=Number($('fatModelBf').value),base=Number($('fatModelBase').value),steps=Number($('fatModelSteps').value);
      if(!(bf>=3&&bf<=65)||!(base>=1000&&base<=4000)||!(steps>=0&&steps<=30000)){alert('Enter valid body-fat, maintenance and baseline-step values.');return;}
      s.fatModelBodyFat=bf/100;s.fatModelBaselineMaintenance=base;s.fatModelBaselineSteps=steps;
      save();renderAll();
    };
  }

  function install(){
    if(typeof state==='undefined'||!state||typeof renderTargets!=='function'||typeof activityEstimate!=='function'||typeof totals!=='function')return false;
    if(window.__lyseFatLossModelInstalled)return true;
    window.__lyseFatLossModelInstalled=true;
    const baseRenderTargets=renderTargets;
    renderTargets=function(){baseRenderTargets.apply(this,arguments);render()};
    render();
    return true;
  }
  if(!install()){
    let tries=0;const timer=setInterval(()=>{tries++;if(install()||tries>180)clearInterval(timer)},100);
  }
})();