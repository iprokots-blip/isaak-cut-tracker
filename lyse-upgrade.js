/* Day navigation, diary editing, backup export and mobile ergonomics. */
(() => {
 const style=document.createElement("style");style.textContent=`
 .input,.btn,.tabs button{min-height:44px}
 .input{font-size:16px!important}
 .btn:disabled{opacity:.48;cursor:not-allowed}
 .day-nav{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}
 .day-nav button{font-size:14px;min-width:44px}
 .diary-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 .diary-actions .btn{min-height:36px;padding:8px 10px}
 .logrow>div:first-child,.foodrow>div:first-child{min-width:0;overflow-wrap:anywhere}
 #scanFoodActions input{width:100%;padding:6px;min-width:0}
 .scan-macro-label{display:block;margin-bottom:4px}
 #scanMealTotal{margin-top:8px}
 .top .row{flex-wrap:wrap}
 @media(max-width:600px){.tabs{padding-bottom:max(5px,env(safe-area-inset-bottom));}.wrap{padding-bottom:calc(100px + env(safe-area-inset-bottom))}.card{min-width:0}.card label{font-size:13px!important}.logrow{align-items:flex-start}.diary-actions{flex-direction:column;align-items:stretch}}
 `;document.head.appendChild(style);
 const row=$("date")?.parentElement;
 if(row){const n=document.createElement("div");n.className="day-nav";n.innerHTML='<button class="btn alt" type="button" data-day="-1" aria-label="Previous day">‹</button><button class="btn alt" type="button" data-day="today">Today</button><button class="btn alt" type="button" data-day="1" aria-label="Next day">›</button><button class="btn alt" type="button" id="lyseExport">Export diary</button>';row.after(n);
 n.onclick=e=>{const key=e.target.dataset.day;if(!key||!state)return;state.selectedDate=key==="today"?melToday():addMel(state.selectedDate,Number(key));renderAll()};
 $("lyseExport").onclick=()=>{if(!state)return;const snapshot={version:3,exportedAt:new Date().toISOString(),...state};const a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"}));a.href=u;a.download="Lyse-backup-"+melToday()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
 }
 $("pass")?.addEventListener("keydown",e=>{if(e.key==="Enter")$("signin").click()});
 $("email")?.addEventListener("keydown",e=>{if(e.key==="Enter")$("pass").focus()});
 let authBusy=false;
 for(const id of ["signin","signup"]){const btn=$(id),old=btn.onclick;btn.onclick=async()=>{if(authBusy)return;authBusy=true;$("signin").disabled=$("signup").disabled=true;try{await old.call(btn)}finally{authBusy=false;$("signin").disabled=$("signup").disabled=false}}}
 const original=renderToday;
 renderToday=function(){
  const result=original.apply(this,arguments);if(!state)return result;
  const rows=$("logs").querySelectorAll(".logrow"),items=logs(state.selectedDate);
  rows.forEach((r,i)=>{const l=items[i];if(!l||r.querySelector(".diary-actions"))return;const del=r.querySelector("button"),actions=document.createElement("div");actions.className="diary-actions";const edit=document.createElement("button");edit.type="button";edit.className="btn alt";edit.textContent="Edit";edit.onclick=()=>{
    const input=prompt("Quantity of "+(l.serving||"serve"),String(l.qty||1));if(input===null)return;const qty=Number(input.replace(",","."));if(!Number.isFinite(qty)||qty<=0)return alert("Enter a positive quantity.");const old=Number(l.qty)||1;const entry=state.logs.find(x=>x.id===l.id);if(!entry)return;
    for(const key of ["calories","protein","carbs","fat"])entry[key]=Math.round(Number(entry[key]||0)*qty/old*100)/100;entry.qty=qty;save();renderAll();
   };if(del){del.before(actions);actions.append(edit,del)}});
  return result;
 };
 // New calendar day follows only when you were viewing today's date; historical dates remain selected.
 let lastDay=melToday();function refreshDay(){const now=melToday();if(now!==lastDay){if(state?.selectedDate===lastDay){state.selectedDate=now;renderAll()}lastDay=now}}
 window.addEventListener("focus",refreshDay);document.addEventListener("visibilitychange",refreshDay);setInterval(refreshDay,30000);
 const oldSearch=searchFoods;
 searchFoods=function(){if(!state)return;oldSearch();const q=$("q").value.trim();if(q||$("cat").value)return;
  const recent=state.logs.slice().reverse(),ids=[...new Set(recent.map(l=>l.foodId))].slice(0,8),foods=ids.map(id=>state.foods.find(f=>f.id===id)).filter(Boolean);if(!foods.length)return;
  const box=document.createElement("section");box.className="notice";box.innerHTML="<b>Recently logged</b>";foods.forEach(f=>{const r=document.createElement("div");r.className="foodrow";const n=document.createElement("span");n.textContent=f.name+" · "+f.serving;const b=document.createElement("button");b.type="button";b.className="btn alt";b.textContent="Add";b.onclick=()=>addFood(f.id);r.append(n,b);box.append(r)});$("foods").prepend(box);
 };
 $("q").oninput=searchFoods;$("cat").onchange=searchFoods;
})();
