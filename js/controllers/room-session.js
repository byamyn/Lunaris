(()=>{
"use strict";
function create(d){
 const rooms=window.LunarisRooms;
 function applyRemoteState(data){
  if(!d.getRemote())return;
  if(data?.game){
   if(d.getScreen()!=="forest"){d.setScreen("forest");d.render();}
   d.onGameState(data);return;
  }
  if(d.getScreen()==="forest")return;
  const room=data.room||null;
  if(!room){d.setRoster([]);d.setHost(true);d.setScreen("lobby");d.render();return}
  d.setCode(room.code);d.setHost(room.hostId===d.getMe());d.setRoster((room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat})));
  const cfg=d.getConfig();
  d.setConfig({...cfg,d:room.settings?.discussionSec||120,v:room.settings?.voteSec||45,pv:room.settings?.publicVotes?1:0,rr:room.settings?.revealRoles?1:0,pub:room.settings?.public?1:0,n:room.settings?.playerCount||cfg.n,fill:room.settings?.fillBots?1:0});
  d.setScreen("wait");d.render();
 }
 async function ensureRemote(){
  if(d.getRemote()&&rooms?.ready)return;
  await rooms.init(data=>applyRemoteState(data),connected=>{d.setNet(!connected);d.render()});
  d.setMe(rooms.user.id);
  if(!d.getRemote()){
   d.setRemote(true);
   try{
    const resumed=await rooms.request("resume");
    d.setCode(resumed.code||resumed.room?.code||d.getCode());
    if(resumed.game){d.setScreen("forest");d.onGameState(resumed)}
    else if(resumed.room){d.setScreen("wait");d.setRoster((resumed.room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat})))}
   }catch{d.setRemote(false)}
  }
 }
 async function connect(code,host){
  try{
   await ensureRemote();
   if(d.getRemote()){d.render();return}
   d.setRemote(true);d.setRoster([]);d.setHost(host);d.setCode(code);d.setError("");d.setScreen("wait");d.render();
   const cfg=d.getConfig(),event=host?"create":"join";
   const payload=host?{code,name:d.getName(),discussionSec:cfg.d,voteSec:cfg.v,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr,public:!!cfg.pub,fillBots:!!cfg.fill,playerCount:cfg.n}:{code,name:d.getName()};
   const result=await rooms.request(event,payload);d.setCode(result.code||code);
   if(result.room){d.setRoster((result.room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat})));d.setHost(result.room.hostId===d.getMe());}
   d.render();
  }catch(error){
   console.error("Lunaris room connection failed",error);d.setRemote(false);
   d.setError(error.message==="room_not_found"?"لم يتم العثور على الغرفة بهذا الرمز":error.message==="account_required"?"سجّل الدخول بحسابك أولاً":error.message==="room_code_taken"?"رمز الغرفة مستخدم، أنشئ غرفة جديدة":"تعذّر الاتصال بالغرفة: "+error.message);
   d.setScreen("play");d.render();
  }
 }
 async function startGame(){
  await ensureRemote();
  const result=await rooms.request("start");
  if(d.getScreen()!=="forest"){d.setScreen("forest");d.onGameState(result);d.render()}
  else d.onGameState(result);
  return result;
 }
 function leave(){
  if(d.getRemote()){void rooms.request("leave").catch(()=>{});d.setRoster([]);d.setRemote(false);d.setHost(true);return}
  d.setHost(true);
 }
 return Object.freeze({ensureRemote,connect,leave,startGame,applyRemoteState});
}
window.LunarisRoomSession=Object.freeze({create});
})();