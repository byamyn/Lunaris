(()=>{
"use strict";
const { createGame, applyAction, viewFor, canGuardTarget } = window.LunarisEngine;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const { ROLE, DESC, NAMES, RI } = window.LunarisConfig;
let ME="me",app=$("#app"),ov=$("#ov");
let remote=false;
let running=false;
let G=null,chat=[],heat={},pick=null,say=null,wsave=false,reveal=false,help=false,talked=-1,ballots={},voteNote=null,notes=[],suspects=new Set(),seerSus=null,prevDead=new Set(),lastPh=null,fresh=[],rec=false,mute=false;try{mute=localStorage.getItem("lg_mute")==="1"}catch{}
let authMode="signin",authBusy=false,authMessage="",settings=false,profileAvatar="",profileCover="",profileCoverLoading=false;
let HOST=true,ROST=[],scr="boot",code="",cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1,pub:0},myName="",skip=new Set(),err="",net=false,rooms=[],roomsLoading=false,sheet="",lastVN="",pph="",lastK="",lastT=0,wl=0,wc=[],dc=[],vaultTab="avatars",vaultAssets={avatars:[],covers:[]},vaultLoading=false,vaultError="",vaultLoadToken=0;try{myName=localStorage.getItem("lg_name")||"";localStorage.removeItem("lg_av")}catch{}
const vib=p=>{try{!mute&&navigator.vibrate&&navigator.vibrate(p)}catch{}};

const isH=id=>!String(id).startsWith("bot_");
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),rnd=a=>a[Math.floor(Math.random()*a.length)];
const pr=()=>remote?G:viewFor(G,ME),nm=id=>esc(G.players.find(p=>p.id===id).name);
const alive=()=>G.players.filter(p=>p.alive),aids=()=>alive().map(p=>p.id),bots=r=>alive().filter(p=>!isH(p.id)&&(!r||p.role===r));
const sfx = window.LunarisAudio.create(() => mute);
function summarize(){const g={},ab=[];for(const[v,x]of Object.entries(ballots)){if(x)(g[x]=g[x]||[]).push(nm(v));else ab.push(nm(v))}
  const rows=Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([x,vs])=>G.settings.publicVotes?`${nm(x)} ← ${vs.join("، ")}`:`${nm(x)}: ${vs.length} صوت`);if(ab.length)rows.push("امتنع: "+ab.join("، "));
  voteNote=rows;notes.push(...rows);ballots={}}
function dispatch(a){const before=G.phase;const nw=Date.now(),r=applyAction(G,a,a.type==="TIMEOUT"?Math.max(nw,G.deadline||0):nw);if(!r.ok){console.warn(a.type,r.error);return false}G=r.state;
  if(a.type==="VOTE")ballots[a.actor]=a.target;
  if((before==="VOTE"||before==="REVOTE")&&G.phase!==before)summarize();
  else if((G.phase==="VOTE"||G.phase==="REVOTE")&&G.phase!==before)ballots={};
  return true}
const accuse=(id,n=1)=>{heat[id]=(heat[id]||0)+n};
const botAI=window.LunarisBots.create({
 getGame:()=>G,getMe:()=>ME,getHeat:()=>heat,getSuspects:()=>suspects,
 getSeerSus:()=>seerSus,setSeerSus:value=>{seerSus=value},
 bots,aids,alive,dispatch,viewFor,canGuardTarget,isHuman:isH,
 rnd,sleep,accuse,post,setSay:value=>{say=value},tap:()=>sfx.tap(),render
});

async function refreshPlayRooms(){
 if(roomsLoading)return;
 roomsLoading=true;err='';rooms=[];render();
 try{
  await roomSession.ensureRemote();
  if(remote){roomsLoading=false;render();return}
  const r=await window.LunarisRooms.request('list');
  rooms=(r.rooms||[]).map(x=>({c:x.code,h:x.hostName,n:x.playerCount,cap:x.maxPlayers})).slice(0,5);
 }catch(e){err=e.message==='anonymous_auth_disabled'?'فعّل تسجيل الدخول المجهول في Supabase حتى تتمكن من استعراض الغرف.':'تعذّر تحديث الغرف العامة'}
 finally{roomsLoading=false;render()}
}

function post(n,x){chat.push({n,t:x})}
function hear(x,n){if(!G)return;for(const p of G.players)if(!isH(p.id)&&p.alive&&x.includes(p.name))accuse(p.id,2);botAI.botReply(x,n)}
function rs(){sheet="";lastVN="";pph="";chat=[];wc=[];dc=[];heat={};talked=-1;pick=null;ballots={};voteNote=null;notes=[];suspects=new Set();seerSus=null;prevDead=new Set();lastPh=null;rec=false;fresh=[];skip=new Set()}
const clean=s=>String(s||"").replace(/[<>&"']/g,"").trim().slice(0,14);
const authController=window.LunarisAuthController.create({
 $,clean,render:()=>render(),getAuthMode:()=>authMode,setAuthMode:value=>{authMode=value},
 setAuthBusy:value=>{authBusy=value},setAuthMessage:value=>{authMessage=value},
 getRemote:()=>remote,setRemote:value=>{remote=value},setGame:value=>{G=value},
 setRoster:value=>{ROST=value},setHost:value=>{HOST=value},setSettings:value=>{settings=value},
 setHelp:value=>{help=value},setName:value=>{myName=value},setAvatar:value=>{profileAvatar=value},
 setError:value=>{err=value},setScreen:value=>{scr=value}
});
const roomSession=window.LunarisRoomSession.create({
 getRemote:()=>remote,setRemote:value=>{remote=value},getMe:()=>ME,setMe:value=>{ME=value},
 getGame:()=>G,setGame:value=>{G=value},getRoster:()=>ROST,setRoster:value=>{ROST=value},
 getHost:()=>HOST,setHost:value=>{HOST=value},getCode:()=>code,setCode:value=>{code=value},
 getConfig:()=>cfg,setConfig:value=>{cfg=value},getName:()=>myName,
 setScreen:value=>{scr=value},setError:value=>{err=value},setNet:value=>{net=value},
 setSkip:value=>{skip=value},setChat:value=>{chat=value},setWolfChat:value=>{wc=value},setDeadChat:value=>{dc=value},
 resetGame:rs,setReveal:value=>{reveal=value},render
});
const vaultController=window.LunarisVaultController.create({
 getTab:()=>vaultTab,getToken:()=>vaultLoadToken,setToken:value=>{vaultLoadToken=value},
 setLoading:value=>{vaultLoading=value},setError:value=>{vaultError=value},
 setAssets:value=>{vaultAssets=value},render
});

const stats=window.LunarisStats.create(()=>G?G.players.find(p=>p.id===ME).role:"");
const gameLoop=window.LunarisLocalGameLoop.create({
 getGame:()=>G,getRemote:()=>remote,getRunning:()=>running,setRunning:value=>{running=value},
 getHost:()=>HOST,getSkip:()=>skip,setSkip:value=>{skip=value},getTalked:()=>talked,setTalked:value=>{talked=value},
 isHuman:isH,viewFor,bots,aids,rnd,sleep,botAI,dispatch,render
});
function act(a){if(remote){void window.LunarisRooms.request("action",{action:a}).catch(e=>{err="تعذر تنفيذ الحركة: "+e.message;render()});pick=null;wsave=false;return}const k=a.type+(a.target||"");if(k===lastK&&Date.now()-lastT<700)return;lastK=k;lastT=Date.now();pick=null;wsave=false;if(HOST&&dispatch(a)){render();gameLoop.loop()}}

/* ───── views ───── */
function home(){
  if((scr==="prof"||scr==="lobby")&&!profileCover&&!profileCoverLoading){profileCoverLoading=true;window.LunarisRooms.listAssets("cover").then(items=>{let key="";try{key=localStorage.getItem("lg_vault_equipped_cover")||""}catch{}const item=items.find(x=>x.asset_key===key)||items.find(x=>x.asset_key==="default-profile-cover");profileCover=item?.imageUrl||""}).catch(()=>{}).finally(()=>{profileCoverLoading=false;if(scr==="prof"||scr==="lobby")render()})}
  const e=err?'<p class="mute sm" style="color:var(--blood)">'+esc(err)+'</p>':"";
  if(scr==="boot")return '<div class="boot-screen" role="status" aria-label="جارٍ التحقق من الجلسة"><span></span></div>';
  if(scr==="login")return window.LunarisAuthPage.render({esc,authMode,authBusy,authMessage});
  if(scr==="lobby")return window.LunarisHomePage.renderLobby({sv:stats.readSummary,esc,profileAvatar,profileCover,myName,err});
  if(scr==="play")return window.LunarisHomePage.renderPlay({e,rooms,roomsLoading,esc});
  if(scr==="forest")return '<div class="forest-shell"><iframe class="forest-frame" src="./Lunaris-forest.html" title="Lunaris — قرية الغابة" allow="autoplay; fullscreen" allowfullscreen></iframe><button class="forest-exit" type="button" data-a="forest-back">العودة إلى الردهة</button></div>';
  if(scr==="create")return window.LunarisRoomsPage.renderCreate({e,cfg});
  if(scr==="prof")return window.LunarisProfilePage.render({esc,ROLE,myName,profileAvatar,profileCover,err});
  if(scr==="vault")return window.LunarisVaultPage.render({esc,vaultTab,vaultLoading,vaultError,vaultAssets,profileAvatar,profileCover,myName});
  if(scr==="hist")return window.LunarisHomePage.renderHistory({history:stats.readHistory(),ROLE});
  if(scr==="events")return window.LunarisHomePage.renderEvents()
  return window.LunarisRoomsPage.renderWait({e,ROST,cfg,remote,code,HOST,ME,esc});
}
function game(){return window.LunarisGamePage.render({G,ME,ROLE,RI,chat,notes,voteNote,sheet,pick,say,fresh,remote,skip,pr,nm,esc,pendN:gameLoop.pendN,wc,dc,wsave})}
function render(){
  if(G){const v0=pr();if(v0.phase!==pph){pph=v0.phase;sheet=""}const vn=JSON.stringify(voteNote||[]);if(vn!==lastVN){lastVN=vn;if(voteNote&&voteNote.length)sheet="log"}}
  if(G){const v=pr();
    if(v.phase!==lastPh){lastPh=v.phase;const f=({NIGHT:sfx.night,DAWN:sfx.dawn,VOTE:sfx.vote,REVOTE:sfx.vote})[v.phase];if(f){f();vib(60)}
      if(v.phase==="GAME_OVER"){const w=(v.me.role==="wolf")===(v.winner==="wolves");w?sfx.win():sfx.lose();if(!rec){rec=true;stats.record(w)}}}
    const dd=new Set(v.players.filter(p=>!p.alive).map(p=>p.id));fresh=[...dd].filter(id=>!prevDead.has(id));prevDead=dd;if(fresh.length){sfx.death();vib([200,80,200])}}
  document.body.classList.toggle("game",!!G);document.body.classList.toggle("night",!!G&&pr().phase==="NIGHT");
  const keep=document.querySelector("#f input,#wf input,#df input"),val=keep?keep.value:"",foc=document.activeElement===keep;
  app.innerHTML=(net?'<div id="net" role="alert">انقطع الاتصال… تتم إعادة المحاولة</div>':"")+(G?game():home());
  if(G&&!wl){wl=1;try{navigator.wakeLock&&navigator.wakeLock.request("screen").catch(()=>{})}catch{}}if(!G)wl=0;
  const ni=document.querySelector("#f input,#wf input,#df input");if(ni){ni.value=val;if(foc)ni.focus()}
  const m=$("#m");if(m)m.scrollTop=m.scrollHeight;
  window.LunarisOverlay.render({ov,reveal,G,pr,ROLE,DESC,ME,esc,settings,help,mute});
}
const clickContext={
 $,
 clean,get render(){return render},refreshPlayRooms,authController,roomSession,vaultController,createGame,NAMES,rs,gameLoop,pr,act,sfx,
 get authMode(){return authMode},set authMode(v){authMode=v},get authMessage(){return authMessage},set authMessage(v){authMessage=v},
 get scr(){return scr},set scr(v){scr=v},get err(){return err},set err(v){err=v},get roomsLoading(){return roomsLoading},set roomsLoading(v){roomsLoading=v},
 get myName(){return myName},set myName(v){myName=v},get profileAvatar(){return profileAvatar},set profileAvatar(v){profileAvatar=v},get profileCover(){return profileCover},set profileCover(v){profileCover=v},get vaultAssets(){return vaultAssets},get code(){return code},set code(v){code=v},get vaultTab(){return vaultTab},set vaultTab(v){vaultTab=v},
 get cfg(){return cfg},set cfg(v){cfg=v},get HOST(){return HOST},set HOST(v){HOST=v},get ME(){return ME},set ME(v){ME=v},
 get ROST(){return ROST},set ROST(v){ROST=v},get G(){return G},set G(v){G=v},get reveal(){return reveal},set reveal(v){reveal=v},
 get sheet(){return sheet},set sheet(v){sheet=v},get mute(){return mute},set mute(v){mute=v},get help(){return help},set help(v){help=v},
 get settings(){return settings},set settings(v){settings=v},get pick(){return pick},set pick(v){pick=v},get wsave(){return wsave},set wsave(v){wsave=v},
 get say(){return say},set say(v){say=v},get remote(){return remote},set remote(v){remote=v},skip
};
window.LunarisClickEvents.bind(clickContext);
window.LunarisForestNavigation.bind(clickContext);

window.LunarisFormEvents.bind({
 getAuthBusy:()=>authBusy,authController,getRemote:()=>remote,getGame:()=>G,
 getName:()=>myName,getHost:()=>HOST,post,hear,render
});
/* ===== Latin digit normalization ===== */
const __latinDigits=s=>String(s).replace(/[٠-٩۰-۹]/g,d=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(d)%10));
function __normalizeLatinDigits(root){
  if(!root)return;
  if(root.nodeType===3){const value=__latinDigits(root.nodeValue);if(value!==root.nodeValue)root.nodeValue=value;return;}
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walk.nextNode())nodes.push(walk.currentNode);
  for(const node of nodes){const value=__latinDigits(node.nodeValue);if(value!==node.nodeValue)node.nodeValue=value}
  if(root.nodeType===1){
    for(const el of [root,...root.querySelectorAll("*")]){
      for(const attr of ["placeholder","aria-label","title","value"]){
        if(el.hasAttribute?.(attr)){const value=__latinDigits(el.getAttribute(attr));if(value!==el.getAttribute(attr))el.setAttribute(attr,value)}
      }
      if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){
        const value=__latinDigits(el.value);if(value!==el.value)el.value=value;
      }
    }
  }
}
__normalizeLatinDigits(document.body);
new MutationObserver(records=>{
  for(const record of records){
    for(const node of record.addedNodes)if(node.nodeType===1||node.nodeType===3)__normalizeLatinDigits(node);
    if(record.type==="characterData")__normalizeLatinDigits(record.target.parentNode);
  }
}).observe(document.body,{subtree:true,childList:true,characterData:true});
document.addEventListener("input",event=>{
  const el=event.target;
  if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){
    const value=__latinDigits(el.value);if(value!==el.value){const start=el.selectionStart,end=el.selectionEnd;el.value=value;try{el.setSelectionRange(start,end)}catch{}}
  }
},true);
/* ===== Lunaris UI layer (engine untouched) ===== */


const __render=render;let lk="";render=function(){__render();const k=G?"game":scr;document.body.dataset.scr=k;document.body.dataset.ph=G?pr().phase:"";if(k!==lk){lk=k;app.classList.remove("enter");void app.offsetWidth;app.classList.add("enter")}};

render();authController.restore();setInterval(()=>{const e=$("#tm");if(e){const s=G&&G.deadline?Math.max(0,Math.ceil((G.deadline-Date.now())/1000)):-1;e.textContent=s>=0?s+" ث":"";e.style.background=s>=0&&s<=10?"#9a2f2f":"";e.style.color=s>=0&&s<=10?"#fff":""}},500);setInterval(()=>{if(remote&&window.LunarisRooms?.ready)window.LunarisRooms.request("heartbeat").catch(()=>{})},5000);render();
})();
