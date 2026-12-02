(()=>{
"use strict";
function create(d){
 const rooms=window.LunarisRooms;
 function applyRemoteState(data){
  if(!d.getRemote())return;
  const room=data.room||null;
  if(!room){d.setGame(null);d.setRoster([]);d.setHost(true);d.setScreen("lobby");d.render();return}
  d.setCode(room.code);d.setHost(room.hostId===d.getMe());d.setRoster((room.members||[]).map(m=>({id:m.id,name:m.name})));
  const cfg=d.getConfig();
  d.setConfig({...cfg,d:room.settings?.discussionSec||120,v:room.settings?.voteSec||45,pv:room.settings?.publicVotes?1:0,rr:room.settings?.revealRoles?1:0,pub:room.settings?.public?1:0,n:room.settings?.playerCount||cfg.n,fill:room.settings?.fillBots?1:0});
  const next=data.view||null;
  if(next&&!d.getGame()){d.resetGame();d.setReveal(true)}
  if(next){d.setGame(next);d.setScreen("game")}else{d.setGame(null);d.setScreen("wait")}
  d.setSkip(new Set(data.skipVotes||[]));
  d.setChat((data.chat||[]).map(m=>({n:m.name,t:m.text})));
  d.setWolfChat((data.wolfChat||[]).map(m=>({n:m.name,t:m.text})));
  d.setDeadChat((data.deadChat||[]).map(m=>({n:m.name,t:m.text})));
  d.render();
 }
 async function ensureRemote(){
  if(d.getRemote()&&rooms?.ready)return;
  await rooms.init(data=>applyRemoteState(data),connected=>{d.setNet(!connected);d.render()});
  d.setMe(rooms.user.id);
  if(!d.getRemote()){
   d.setRemote(true);
   try{const resumed=await rooms.request("resume");d.setCode(resumed.code||d.getCode());d.setScreen("wait")}
   catch{d.setRemote(false)}
  }
 }
 async function connect(c,host){
  try{
   await ensureRemote();
   if(d.getRemote()){d.render();return}
   d.setRemote(true);d.setGame(null);d.setRoster([]);d.setHost(host);d.setCode(c);d.setError("");d.setScreen("wait");d.render();
   const cfg=d.getConfig(),event=host?"create":"join";
   const payload=host?{name:d.getName(),discussionSec:cfg.d,voteSec:cfg.v,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr,public:!!cfg.pub,fillBots:!!cfg.fill,playerCount:cfg.n}:{code:c,name:d.getName()};
   const result=await rooms.request(event,payload);d.setCode(result.code||c);
  }catch(e){
   console.error("Lunaris room connection failed",e);d.setRemote(false);d.setGame(null);
   d.setError(e.message==="room_not_found"?"لم يتم العثور على الغرفة بهذا الرمز":e.message==="anonymous_auth_disabled"?"يجب تفعيل الدخول المجهول في Supabase أولاً":"تعذّر الاتصال بالغرفة: "+e.message);
   d.setScreen("lobby");d.render();
  }
 }
 function leave(){
  if(d.getRemote()){void rooms.request("leave").catch(()=>{});d.setGame(null);d.setRoster([]);d.setRemote(false);d.setHost(true);return}
  d.setHost(true);
 }
 return Object.freeze({ensureRemote,connect,leave,applyRemoteState});
}
window.LunarisRoomSession=Object.freeze({create});
})();