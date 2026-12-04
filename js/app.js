(()=>{
"use strict";
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const {ROLE,DESC,NAMES}=window.LunarisConfig;
let app=$("#app"),ov=$("#ov"),remote=false;
let mute=false;try{mute=localStorage.getItem("lg_mute")==="1"}catch{}
let authMode="signin",authBusy=false,authMessage="",settings=false,help=false,profileAvatar="",profileCover="",profileCoverLoading=false;
let forestBridge=null,HOST=true,ROST=[],scr="boot",code="",cfg={n:8,d:120,v:45,pv:0,rr:1,fill:0,pub:0},myName="",err="",net=false,rooms=[],roomsLoading=false,vaultTab="avatars",vaultAssets={avatars:[],covers:[]},vaultLoading=false,vaultError="",vaultLoadToken=0,ME="me";
try{myName=localStorage.getItem("lg_name")||"";localStorage.removeItem("lg_av")}catch{}
async function refreshPlayRooms(){
 if(roomsLoading)return;
 roomsLoading=true;err="";rooms=[];render();
 try{
  await roomSession.ensureRemote();
  if(remote){roomsLoading=false;render();return}
  const r=await window.LunarisRooms.request("list");
  rooms=(r.rooms||[]).map(x=>({c:x.code,h:x.hostName,n:x.playerCount,cap:x.maxPlayers})).slice(0,5);
 }catch(e){err=e.message==="anonymous_auth_disabled"?"فعّل تسجيل الدخول المجهول في Supabase حتى تتمكن من استعراض الغرف.":"تعذّر تحديث الغرف العامة"}
 finally{roomsLoading=false;render()}
}
const clean=s=>String(s||"").replace(/[<>&"']/g,"").trim().slice(0,14);
const authController=window.LunarisAuthController.create({
 $,clean,render:()=>render(),getAuthMode:()=>authMode,setAuthMode:value=>{authMode=value},
 setAuthBusy:value=>{authBusy=value},setAuthMessage:value=>{authMessage=value},
 getRemote:()=>remote,setRemote:value=>{remote=value},
 setRoster:value=>{ROST=value},setHost:value=>{HOST=value},setSettings:value=>{settings=value},
 setHelp:value=>{help=value},setName:value=>{myName=value},setAvatar:value=>{profileAvatar=value},
 setError:value=>{err=value},setScreen:value=>{scr=value}
});
const roomSession=window.LunarisRoomSession.create({
 getRemote:()=>remote,setRemote:value=>{remote=value},getMe:()=>ME,setMe:value=>{ME=value},
 getRoster:()=>ROST,setRoster:value=>{ROST=value},
 getHost:()=>HOST,setHost:value=>{HOST=value},getCode:()=>code,setCode:value=>{code=value},
 getConfig:()=>cfg,setConfig:value=>{cfg=value},getName:()=>myName,
 getScreen:()=>scr,onGameState:data=>forestBridge?.deliver(data),onRoomPosition:data=>forestBridge?.deliver({type:"position",position:data}),
 setScreen:value=>{scr=value},setError:value=>{err=value},setNet:value=>{net=value},render
});
forestBridge=window.LunarisForestBridge.bind({rooms:window.LunarisRooms,getCode:()=>code,getRemote:()=>remote,setError:value=>{err=value},render:()=>render()});
const vaultController=window.LunarisVaultController.create({
 getTab:()=>vaultTab,getToken:()=>vaultLoadToken,setToken:value=>{vaultLoadToken=value},
 setLoading:value=>{vaultLoading=value},setError:value=>{vaultError=value},
 setAssets:value=>{vaultAssets=value},render
});
const stats=window.LunarisStats.create();
function home(){
 if((scr==="prof"||scr==="lobby")&&!profileCover&&!profileCoverLoading){
  profileCoverLoading=true;
  window.LunarisRooms.listAssets("cover").then(items=>{
   let key="";try{key=localStorage.getItem("lg_vault_equipped_cover")||""}catch{}
   const item=items.find(x=>x.asset_key===key)||items.find(x=>x.asset_key==="default-profile-cover");
   profileCover=item?.imageUrl||"";
  }).catch(()=>{}).finally(()=>{profileCoverLoading=false;if(scr==="prof"||scr==="lobby")render()});
 }
 const e=err?'<p class="mute sm" style="color:var(--blood)">'+esc(err)+'</p>':"";
 if(scr==="boot")return '<div class="boot-screen" role="status" aria-label="جارٍ التحقق من الجلسة"><span></span></div>';
 if(scr==="login")return window.LunarisAuthPage.render({esc,authMode,authBusy,authMessage});
 if(scr==="lobby")return window.LunarisHomePage.renderLobby({sv:stats.readSummary,esc,profileAvatar,profileCover,myName,err});
 if(scr==="play")return window.LunarisHomePage.renderPlay({e,rooms,roomsLoading,esc});
 if(scr==="forest")return window.LunarisForestPage.render({code});
 if(scr==="create")return window.LunarisRoomsPage.renderCreate({e,cfg});
 if(scr==="prof")return window.LunarisProfilePage.render({esc,ROLE,myName,profileAvatar,profileCover,err});
 if(scr==="vault")return window.LunarisVaultPage.render({esc,vaultTab,vaultLoading,vaultError,vaultAssets,profileAvatar,profileCover,myName});
 if(scr==="hist")return window.LunarisHomePage.renderHistory({history:stats.readHistory(),ROLE});
 if(scr==="events")return window.LunarisHomePage.renderEvents();
 return window.LunarisRoomsPage.renderWait({e,ROST,cfg,remote,code,HOST,ME,esc,gameStarted:roomSession.isGameStarted});
}
function render(){
 document.body.classList.remove("game","night");
 const keep=document.querySelector("#f input,#wf input,#df input"),val=keep?keep.value:"",foc=document.activeElement===keep;
 app.innerHTML=(net?'<div id="net" role="alert">انقطع الاتصال… تتم إعادة المحاولة</div>':"")+home();
 const ni=document.querySelector("#f input,#wf input,#df input");if(ni){ni.value=val;if(foc)ni.focus()}
 const m=$("#m");if(m)m.scrollTop=m.scrollHeight;
 window.LunarisOverlay.render({ov,ROLE,DESC,settings,help,mute});
}
const clickContext={
 $,clean,get render(){return render},refreshPlayRooms,authController,roomSession,vaultController,NAMES,
 get authMode(){return authMode},set authMode(v){authMode=v},get authMessage(){return authMessage},set authMessage(v){authMessage=v},
 get scr(){return scr},set scr(v){scr=v},get err(){return err},set err(v){err=v},get roomsLoading(){return roomsLoading},set roomsLoading(v){roomsLoading=v},
 get myName(){return myName},set myName(v){myName=v},get profileAvatar(){return profileAvatar},set profileAvatar(v){profileAvatar=v},get profileCover(){return profileCover},set profileCover(v){profileCover=v},
 get vaultAssets(){return vaultAssets},get code(){return code},set code(v){code=v},get vaultTab(){return vaultTab},set vaultTab(v){vaultTab=v},
 get cfg(){return cfg},set cfg(v){cfg=v},get HOST(){return HOST},set HOST(v){HOST=v},get ME(){return ME},set ME(v){ME=v},
 get ROST(){return ROST},set ROST(v){ROST=v},get mute(){return mute},set mute(v){mute=v},get help(){return help},set help(v){help=v},
 get settings(){return settings},set settings(v){settings=v},get remote(){return remote},set remote(v){remote=v}
};
window.LunarisClickEvents.bind(clickContext);
window.LunarisForestNavigation.bind(clickContext);
window.LunarisFormEvents.bind({getAuthBusy:()=>authBusy,authController});
const latinDigits=s=>String(s).replace(/[٠-٩۰-۹]/g,d=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(d)%10));
function normalizeDigits(root){
 if(!root)return;
 if(root.nodeType===3){const next=latinDigits(root.nodeValue);if(next!==root.nodeValue)root.nodeValue=next;return}
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
 while(walk.nextNode())nodes.push(walk.currentNode);
 for(const node of nodes){const next=latinDigits(node.nodeValue);if(next!==node.nodeValue)node.nodeValue=next;}
 if(root.nodeType===1)for(const el of [root,...root.querySelectorAll("*")]){
  for(const attr of ["placeholder","aria-label","title","value"])if(el.hasAttribute?.(attr))el.setAttribute(attr,latinDigits(el.getAttribute(attr)));
  if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement)el.value=latinDigits(el.value);
 }
}
normalizeDigits(document.body);
new MutationObserver(records=>{for(const record of records){for(const node of record.addedNodes)if(node.nodeType===1||node.nodeType===3)normalizeDigits(node);if(record.type==="characterData")normalizeDigits(record.target.parentNode)}}).observe(document.body,{subtree:true,childList:true,characterData:true});
document.addEventListener("input",event=>{const el=event.target;if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){const value=latinDigits(el.value);if(value!==el.value){const start=el.selectionStart,end=el.selectionEnd;el.value=value;try{el.setSelectionRange(start,end)}catch{}}}},true);
const baseRender=render;let lastScreen="";
render=function(){baseRender();const screen=scr;document.body.dataset.scr=screen;document.body.dataset.ph="";if(screen!==lastScreen){lastScreen=screen;app.classList.remove("enter");void app.offsetWidth;app.classList.add("enter")}};
render();
window.setTimeout(()=>{
 if(scr==="boot"){
  scr="login";
  authMessage="تعذّر إكمال التهيئة. يمكنك تسجيل الدخول والمحاولة مجدداً.";
  render();
 }
},12000);
Promise.resolve().then(()=>authController.restore()).catch(error=>{
 console.error("Lunaris startup failed",error);
 if(scr==="boot"){
  scr="login";
  authMessage="تعذّر تشغيل اللعبة. حدّث الصفحة أو سجّل الدخول مجدداً.";
  render();
 }
});
setInterval(()=>{if(remote&&window.LunarisRooms?.ready)window.LunarisRooms.request("heartbeat").catch(()=>{})},5000);
render();
})();