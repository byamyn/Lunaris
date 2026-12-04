(()=>{
"use strict";
function bind({rooms,getCode,getRemote,setError,render}){
 let readyFrame=null,pending=null,busy=false;
 function frame(){return document.querySelector(".forest-frame")}
 function deliver(state){
  pending=state;
  const current=frame();
  if(current?.contentWindow&&readyFrame===current.contentWindow){
   current.contentWindow.postMessage({type:"lunaris:state",state},location.origin);
   pending=null;
  }
 }
 async function onMessage(event){
  const current=frame();
  if(event.origin!==location.origin||!current||event.source!==current.contentWindow)return;
  const data=event.data||{};
  if(data.type==="lunaris:forest-ready"){
   readyFrame=event.source;
   if(pending){deliver(pending);return}
   if(busy)return;
   busy=true;
   try{
    const state=await rooms.request("state",{code:getCode()});
    deliver(state);
   }catch(error){
    setError("تعذّر تحميل حالة المباراة: "+error.message);
    render();
   }finally{busy=false}
  }
 }
 window.addEventListener("message",onMessage);
 return Object.freeze({deliver});
}
window.LunarisForestBridge=Object.freeze({bind});
})();