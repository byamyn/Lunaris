(()=>{
"use strict";
function render({ov,reveal,G,pr,ROLE,DESC,ME,esc,settings,help,mute}){
 if(reveal&&G){
  const v=pr();
  if(!ov.querySelector(".flip")){
   ov.hidden=false;
   ov.innerHTML=window.LunarisDialogs.renderRoleReveal({role:v.me.role,roleName:ROLE[v.me.role],description:DESC[v.me.role],wolfNames:v.me.role==="wolf"?v.players.filter(p=>p.role==="wolf"&&p.id!==ME).map(p=>esc(p.name)).join("، ")||"لا أحد":""});
  }
 }else if(settings){
  ov.hidden=false;
  ov.innerHTML=window.LunarisDialogs.renderSettings({mute});
 }else if(help){
  ov.hidden=false;
  ov.innerHTML=window.LunarisDialogs.renderHelp({roles:Object.keys(ROLE).map(r=>({name:ROLE[r],description:DESC[r]}))});
 }else{
  ov.hidden=true;
  ov.innerHTML="";
 }
}
window.LunarisOverlay=Object.freeze({render});
})();
