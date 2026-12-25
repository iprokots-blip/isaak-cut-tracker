/* Field-level optimistic sync. Pending changes survive reload; cloud writes use compare-and-swap. */
const copyState = x => JSON.parse(JSON.stringify(x ?? null));
const eqState = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const dict = x => x && typeof x==="object" && !Array.isArray(x) ? x : {};
const arr = x => Array.isArray(x)?x:Object.values(dict(x)).filter(v=>v&&typeof v==="object");
function normalizeState(s){
 s=dict(s); return {...s,foods:arr(s.foods).filter(f=>f?.id&&f?.name),logs:arr(s.logs).filter(l=>l?.id&&l?.date),settings:dict(s.settings),weights:dict(s.weights),activities:dict(s.activities),bodyFatEstimates:dict(s.bodyFatEstimates),deletedFoods:dict(s.deletedFoods),_lyseMigrations:dict(s._lyseMigrations)};
}
const indexLogs = logs=>new Map(arr(logs).map(x=>[String(x.id),x]));
let knownLogs=new Map(), pendingLogs=new Map(), syncBase=null, syncPending={}, cacheOwner=null;
const journalKey=()=> "lyse.logs."+user.id+".";
const syncKey=()=> "lyse.pending.v3."+user.id;
const cacheKey=()=> "lyse.diary.v3."+user.id;
function safeRead(key,fallback){try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}}
function safeWrite(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
function restoreLogs(){
 pendingLogs=new Map();const prefix=journalKey();
 try{for(const key of Object.keys(localStorage)){if(key.startsWith(prefix))pendingLogs.set(key.slice(prefix.length),safeRead(key,null))}}catch{}
 const m=indexLogs(state.logs);for(const [id,val] of pendingLogs)val?m.set(id,val):m.delete(id);
 state.logs=[...m.values()];knownLogs=indexLogs(state.logs);return pendingLogs.size>0;
}
function diffState(before,after){
 const changes={};
 for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
  if(key==="selectedDate")continue;
  const old=before?.[key],next=after?.[key];
  if(eqState(old,next))continue;
  if(key==="logs"||key==="foods"){
   const a=indexLogs(old),b=indexLogs(next),patch={};
   for(const id of new Set([...a.keys(),...b.keys()]))if(!eqState(a.get(id),b.get(id)))patch[id]=b.has(id)?copyState(b.get(id)):null;
   changes[key]=patch;
  }else if(["settings","weights","activities","bodyFatEstimates","deletedFoods","_lyseMigrations"].includes(key)){
   const a=dict(old),b=dict(next),patch={};
   for(const id of new Set([...Object.keys(a),...Object.keys(b)]))if(!eqState(a[id],b[id]))patch[id]=Object.prototype.hasOwnProperty.call(b,id)?{value:copyState(b[id])}:{remove:true};
   changes[key]=patch;
  }else changes[key]={replace:copyState(next)};
 }
 return changes;
}
function mergeChanges(a,b){const out={...a};for(const [k,v] of Object.entries(b))out[k]={...out[k],...v};return out}
function applyChanges(original,changes){
 const out=normalizeState(copyState(original));
 for(const [key,patch] of Object.entries(changes)){
  if(key==="logs"||key==="foods"){
   const m=indexLogs(out[key]);for(const [id,val] of Object.entries(patch))val===null?m.delete(id):m.set(id,val);
   out[key]=[...m.values()];
  }else if(["settings","weights","activities","bodyFatEstimates","deletedFoods","_lyseMigrations"].includes(key)){
   for(const [id,op] of Object.entries(patch))op.remove?delete out[key][id]:out[key][id]=op.value;
  }else if("replace" in patch)out[key]=patch.replace;
 }
 out.foods=out.foods.filter(f=>!out.deletedFoods[f.id]);
 return out;
}
function initialiseSync(){
 syncPending=safeRead(syncKey(),{});cacheOwner=user.id;
 if(pendingLogs.size){const p={};for(const [id,v] of pendingLogs)p[id]=v;syncPending=mergeChanges(syncPending,{logs:p})}
 state=applyChanges(state,syncPending);syncBase=copyState(state);knownLogs=indexLogs(state.logs);safeWrite(cacheKey(),state);
}
function hasPendingSync(){return Object.keys(syncPending).some(k=>Object.keys(syncPending[k]).length)}
function recordLogs(){
 if(!syncBase)syncBase=normalizeState({});
 syncPending=mergeChanges(syncPending,diffState(syncBase,state));syncBase=copyState(state);knownLogs=indexLogs(state.logs);
 safeWrite(syncKey(),syncPending);safeWrite(cacheKey(),state);
}
function clearCachedDiary(){try{if(user){localStorage.removeItem(cacheKey());localStorage.removeItem(syncKey())}}catch{}syncBase=null;syncPending={};cacheOwner=null}
function restoreCachedDiary(){
 const cached=safeRead(cacheKey(),null);if(!cached)return false;
 state=normalizeState(cached);restoreLogs();initialiseSync();state.selectedDate=melToday();renderAll();$("auth").classList.add("hidden");$("signout").classList.remove("hidden");
 status("Offline · local diary");startSessionKeepAlive();startPolling();if(hasPendingSync())save();return true;
}
async function writeSnapshot(){
 const owner=user.id,path="/rest/v1/app_state?user_id=eq."+encodeURIComponent(owner), sent=copyState(syncPending);
 const [row]=await jsonFetch(path+"&select=updated_at,state",{cache:"no-store"},true);
 if(!row||user?.id!==owner)throw Error("Missing account record");
 const base=await seed().catch(()=>({})), remote=mergeSeed(row.state,base);
 const snapshot=applyChanges(remote,sent);
 const match=row.updated_at==null?"is.null":"eq."+encodeURIComponent(row.updated_at);
 const updated=await jsonFetch(path+"&updated_at="+match+"&select=updated_at",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({state:snapshot,updated_at:new Date().toISOString()})},true);
 if(!updated?.length)throw Error("Concurrent update, retrying");
 if(user?.id!==owner)return;
 for(const [key,patch] of Object.entries(sent)){
  for(const [id,val] of Object.entries(patch))if(eqState(syncPending[key]?.[id],val))delete syncPending[key][id];
  if(!Object.keys(syncPending[key]||{}).length)delete syncPending[key];
 }
 for(const [id,val] of pendingLogs){if(eqState(sent.logs?.[id],val)){pendingLogs.delete(id);try{localStorage.removeItem(journalKey()+id)}catch{}}}
 const selected=state.selectedDate;
 state=applyChanges(snapshot,syncPending);state.selectedDate=selected;syncBase=copyState(state);knownLogs=indexLogs(state.logs);
 safeWrite(syncKey(),syncPending);safeWrite(cacheKey(),state);
}
function acceptRemote(incoming){
 const selected=state.selectedDate;state=normalizeState(incoming);state.selectedDate=selected;syncBase=copyState(state);knownLogs=indexLogs(state.logs);safeWrite(cacheKey(),state);
}
