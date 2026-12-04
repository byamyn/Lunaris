(()=>{
"use strict";
function create(d){
 const rooms=window.LunarisRooms;
 let fullCode="",gameStarted=false,reconnectTimer=null,reconnectDelay=1000,reconnecting=false;
 function equippedCharacter(){try{return localStorage.getItem("lg_vault_equipped_character")||"lunaris-original-character"}catch{return"lunaris-original-character"}}
 function watchRoom(room){
  if(!room?.fullCode)return;
  fullCode=room.fullCode;
  rooms.subscribeRoom(fullCode,position=>d.onRoomPosition(position)).catch(error=>{
   console.warn("Lunaris room position channel unavailable",error);
   d.setNet(true);
  });
 }
 function applyRemoteState(data){
  if(!d.getRemote())return;
  if(data?.type==="position"){d.onRoomPosition(data);return}
  if(data?.room)watchRoom(data.room);
  if(data?.game){
   gameStarted=true;
   if(d.getScreen()!=="forest"){d.setScreen("forest");d.render()}
   d.onGameState(data);return;
  }
  gameStarted=false;
  if(d.getScreen()==="forest")return;
  const room=data.room||null;
  if(!room){gameStarted=false;d.setRoster([]);d.setHost(true);d.setScreen("lobby");d.render();return}
  d.setCode(room.code);d.setHost(room.hostId===d.getMe());d.setRoster((room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat,characterKey:m.characterKey||"lunaris-original-character"})));
  const cfg=d.getConfig();
  d.setConfig({...cfg,d:room.settings?.discussionSec||120,v:room.settings?.voteSec||45,pv:room.settings?.publicVotes?1:0,rr:room.settings?.revealRoles?1:0,pub:room.settings?.public?1:0,n:room.settings?.playerCount||cfg.n,fill:room.settings?.fillBots?1:0});
  d.setScreen("wait");d.render();
 }
 function queueReconnect(){
  if(reconnectTimer||reconnecting||!d.getRemote())return;
  reconnectTimer=setTimeout(async()=>{
   reconnectTimer=null;reconnecting=true;
   try{
    await rooms.init(data=>applyRemoteState(data),connected=>{d.setNet(!connected);if(d.getScreen()!=="forest")d.render()});
    d.setMe(rooms.user.id);
    const fresh=await rooms.request("state",{code:d.getCode()});
    applyRemoteState(fresh);
    reconnectDelay=1000;
   }catch(error){
    console.warn("Lunaris reconnect attempt failed",error);
    reconnectDelay=Math.min(15000,reconnectDelay*2);
   }finally{
    reconnecting=false;
    if(d.getRemote()&&!rooms.ready)queueReconnect();
   }
  },reconnectDelay);
 }
 async function ensureRemote(){
  if(d.getRemote()&&rooms?.ready)return;
  await rooms.init(data=>applyRemoteState(data),connected=>{
   d.setNet(!connected);
   if(d.getScreen()!=="forest")d.render();
   if(connected){reconnectDelay=1000;if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null}}
   else if(d.getRemote())queueReconnect();
  });
  d.setMe(rooms.user.id);
  if(!d.getRemote()){
   try{
    const resumed=await rooms.request("resume");
    const room=resumed.room||null;
    if(room||resumed.game){
     d.setRemote(true);
     d.setCode(resumed.code||room?.code||d.getCode());
     if(room){
      watchRoom(room);
      d.setHost(room.hostId===d.getMe());
      d.setRoster((room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat,characterKey:m.characterKey||"lunaris-original-character"})));
      const cfg=d.getConfig();
      d.setConfig({...cfg,d:room.settings?.discussionSec||120,v:room.settings?.voteSec||45,pv:room.settings?.publicVotes?1:0,rr:room.settings?.revealRoles?1:0,pub:room.settings?.public?1:0,n:room.settings?.playerCount||cfg.n,fill:room.settings?.fillBots?1:0});
     }
     if(resumed.game){gameStarted=true;d.setScreen("forest");d.onGameState(resumed);d.render()}
     else if(room){d.setScreen("wait");d.render()}
    }else{
     d.setRemote(false);
    }
   }catch{
    d.setRemote(false);
   }
  }
 }
 async function connect(code,host){
  try{
   await ensureRemote();
   if(d.getRemote()){d.render();return}
   d.setRemote(true);d.setRoster([]);d.setHost(host);d.setCode(code);d.setError("");d.setScreen("wait");d.render();
   const cfg=d.getConfig(),event=host?"create":"join";
   const payload=host?{code,name:d.getName(),characterKey:equippedCharacter(),discussionSec:cfg.d,voteSec:cfg.v,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr,public:!!cfg.pub,fillBots:!!cfg.fill,playerCount:cfg.n}:{code,name:d.getName(),characterKey:equippedCharacter()};
   const result=await rooms.request(event,payload);d.setCode(result.code||code);
   if(result.room){watchRoom(result.room);d.setRoster((result.room.members||[]).map(m=>({id:m.id,name:m.name,seat:m.seat,characterKey:m.characterKey||"lunaris-original-character"})));d.setHost(result.room.hostId===d.getMe());}
   d.render();
  }catch(error){
   console.error("Lunaris room connection failed",error);d.setRemote(false);
   d.setError(error.message==="room_not_found"?"لم يتم العثور على الغرفة بهذا الرمز":error.message==="account_required"?"سجّل الدخول بحسابك أولاً":error.message==="room_code_taken"?"رمز الغرفة مستخدم، أنشئ غرفة جديدة":error.message==="room_full"?"الغرفة ممتلئة":error.message==="room_not_open"?"هذه الغرفة لم تعد تستقبل لاعبين":"تعذّر الاتصال بالغرفة: "+error.message);
   d.setScreen("play");d.render();
  }
 }
 async function startGame(){
  await ensureRemote();
  const result=gameStarted?await rooms.request("state",{code:d.getCode()}):await rooms.request("start");
  gameStarted=true;
  if(result.room)watchRoom(result.room);
  if(d.getScreen()!=="forest"){d.setScreen("forest");d.onGameState(result);d.render()}
  else d.onGameState(result);
  return result;
 }
 function leave(){
  if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null}
  reconnecting=false;reconnectDelay=1000;
  if(d.getRemote()){
   void rooms.request("leave").catch(()=>{});
   void rooms.unsubscribeRoom();
   fullCode="";gameStarted=false;d.setRoster([]);d.setRemote(false);d.setHost(true);return;
  }
  d.setHost(true);
 }
 return Object.freeze({ensureRemote,connect,leave,startGame,applyRemoteState,get isGameStarted(){return gameStarted}});
}
window.LunarisRoomSession=Object.freeze({create});
})();