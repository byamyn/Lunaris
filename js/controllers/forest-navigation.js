(()=>{
"use strict";
function bind(ctx){
 if(!ctx||typeof ctx.render!=="function")throw new TypeError("Lunaris forest navigation context is required");
 document.addEventListener("click",event=>{
  const control=event.target.closest("[data-a]");
  if(!control)return;
  switch(control.dataset.a){
   case"forest-start":
    if(!ctx.remote||!ctx.code){ctx.err="أنشئ غرفة أو انضم إلى غرفة أولاً.";ctx.scr="play";ctx.render();break;}
    ctx.err="";
    ctx.roomSession.startGame().catch(error=>{ctx.err=error.message==="not_enough_players"?"تحتاج الغرفة إلى 6 لاعبين حقيقيين على الأقل لبدء المباراة.":error.message==="host_only"?"المضيف وحده يستطيع بدء المباراة.":"تعذّر بدء المباراة: "+error.message;ctx.render()});
    break;
   case"forest-back":
    ctx.err="";ctx.scr="wait";ctx.render();break;
  }
 });
}
window.LunarisForestNavigation=Object.freeze({bind});
})();