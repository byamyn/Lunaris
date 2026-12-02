(()=>{
"use strict";
function bind({getAuthBusy,authController,getRemote,getGame,getName,getHost,post,hear,render}){
 document.addEventListener("submit",e=>{
  const id=e.target.id;
  if(id==="auth-form"){e.preventDefault();if(!getAuthBusy())authController.submit();return}
  if(id==="wf"||id==="df"){
   e.preventDefault();if(!getRemote())return;
   const i=e.target.querySelector("input"),x=i.value.trim();if(!x)return;
   window.LunarisRooms.request("chat",{text:x,channel:id==="wf"?"wolves":"dead"}).catch(()=>{});i.value="";return;
  }
  if(id!=="f")return;
  e.preventDefault();const i=e.target.querySelector("input"),x=i.value.trim();if(!x||!getGame())return;
  if(getRemote()){window.LunarisRooms.request("chat",{text:x,channel:"public"}).catch(()=>{});i.value="";return}
  post(getName(),x);if(getHost())hear(x,getName());i.value="";render();
 });
}
window.LunarisFormEvents=Object.freeze({bind});
})();
