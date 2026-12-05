(()=>{
"use strict";
function bind({rooms,getCode,getRemote,setError,render}){
 let readyFrame=null,pending=null,busy=false,moveBusy=false,tickBusy=false,voteBusy=false,nightBusy=false,chatBusy=false;
 function frame(){return document.querySelector(".forest-frame")}
 function notifyAction(action,ok,message){
  const current=frame();
  if(current?.contentWindow&&readyFrame===current.contentWindow)
   current.contentWindow.postMessage({type:"lunaris:action-result",action,ok,message},location.origin);
 }
 async function loadForestState(){
  const target=frame(),targetWindow=target?.contentWindow;
  if(!targetWindow)return;
  readyFrame=targetWindow;busy=true;pending=null;
  try{
   const state=await rooms.request("state",{code:getCode()});
   if(frame()?.contentWindow!==targetWindow)return;
   if(!state?.game||!state?.self?.role){
    targetWindow.postMessage({type:"lunaris:load-error",message:"لم تصل بيانات المباراة الصحيحة من الخادم. ارجع إلى غرفة الانتظار ثم أعد الدخول."},location.origin);
    return;
   }
   deliver(state);
  }catch(error){
   if(frame()?.contentWindow===targetWindow)
    targetWindow.postMessage({type:"lunaris:load-error",message:"تعذّر تحميل المباراة: "+error.message},location.origin);
  }finally{
   busy=false;
   const latest=frame()?.contentWindow;
   if(latest&&latest!==targetWindow){readyFrame=latest;void loadForestState();}
  }
 }
 function deliver(state){
  if(state?.type==="position"){
   const current=frame();
   if(current?.contentWindow&&readyFrame===current.contentWindow)
    current.contentWindow.postMessage({type:"lunaris:position",position:state.position},location.origin);
   return;
  }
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
   if(busy)return;
   void loadForestState();
   return;
  }
  if(data.type==="lunaris:tick"&&getRemote()&&!tickBusy){
   tickBusy=true;
   try{
    const state=await rooms.request("tick",{code:getCode()});
    deliver(state);
   }catch(error){
    if(error.message==="conflict"){
     try{
      const fresh=await rooms.request("state",{code:getCode()});
      deliver(fresh);
      if(fresh?.game&&Number(fresh.game.deadline||0)<=Date.now()){
       deliver(await rooms.request("tick",{code:getCode()}));
      }
     }catch(refreshError){setError("تعذّر تحديث حالة المباراة: "+refreshError.message);}
    }else setError("تعذّر تحديث مرحلة المباراة: "+error.message);
   }finally{tickBusy=false}
   return;
  }
  if(data.type==="lunaris:hunter-action"&&getRemote()&&!nightBusy){
   nightBusy=true;
   try{
    const state=await rooms.request("hunter-action",{code:getCode(),targetUserId:data.targetUserId});
    deliver(state);
    notifyAction("hunter",true,"تم تأكيد طلقة الصياد من الخادم");
   }catch(error){
    notifyAction("hunter",false,"لم تُنفّذ الطلقة: "+error.message);
    setError("تعذّر تنفيذ طلقة الصياد: "+error.message);
   }finally{nightBusy=false}
   return;
  }
  if(data.type==="lunaris:vote"&&getRemote()&&!voteBusy){
   voteBusy=true;
   try{
    const state=await rooms.request("vote",{code:getCode(),targetUserId:data.targetUserId??null});
    deliver(state);
    notifyAction("vote",true,"تم تسجيل تصويتك بنجاح");
   }catch(error){
    notifyAction("vote",false,"لم يُسجّل التصويت: "+error.message);
    setError("تعذّر تسجيل التصويت: "+error.message);
   }finally{voteBusy=false}
   return;
  }
  if(data.type==="lunaris:night-action"&&getRemote()&&!nightBusy){
   nightBusy=true;
   try{
    const state=await rooms.request("night-action",{
     code:getCode(),action:data.action,targetUserId:data.targetUserId??null
    });
    deliver(state);
    notifyAction("night",true,"تم تأكيد قرارك من الخادم");
   }catch(error){
    notifyAction("night",false,"لم يُنفّذ قرارك: "+error.message);
    setError("تعذّر تنفيذ دورك الليلي: "+error.message);
   }finally{nightBusy=false}
   return;
  }
  if(data.type==="lunaris:chat"&&getRemote()&&!chatBusy){
   chatBusy=true;
   try{
    const state=await rooms.request("chat",{code:getCode(),message:data.message});
    deliver(state);
   }catch(error){
    setError(error.message==="chat_closed"?"انتهى وقت النقاش":error.message==="player_eliminated"?"اللاعب الميت لا يستطيع المشاركة في النقاش":"تعذّر إرسال الرسالة: "+error.message);
   }finally{chatBusy=false}
   return;
  }
  if(data.type==="lunaris:move"&&getRemote()&&!moveBusy){
   moveBusy=true;
   try{
    await rooms.request("move",{
     code:getCode(),x:data.x,y:data.y,dx:data.dx,dy:data.dy,moving:!!data.moving
    });
   }catch(error){
    const details=error.details;
    if(details&&Number.isFinite(details.x)&&Number.isFinite(details.y)){
     // The server rejected the step: snap the player back to the last position it accepted.
     frame()?.contentWindow?.postMessage({type:"lunaris:correction",x:details.x,y:details.y,reason:error.message},location.origin);
    }else if(!["move_too_fast","blocked_position","movement_closed"].includes(error.message))setError("انقطع اتصال حركة اللاعب: "+error.message);
   }finally{moveBusy=false}
  }
 }
 window.addEventListener("message",onMessage);
 return Object.freeze({deliver});
}
window.LunarisForestBridge=Object.freeze({bind});
})();