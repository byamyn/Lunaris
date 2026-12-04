(()=>{
"use strict";
function bind(ctx){
 if(!ctx||typeof ctx.render!=="function")throw new TypeError("Lunaris forest navigation context is required");
 document.addEventListener("click",event=>{
  const control=event.target.closest("[data-a]");
  if(!control)return;
  switch(control.dataset.a){
   case"forest-start":
    ctx.G=null;
    ctx.err="";
    ctx.scr="forest";
    ctx.render();
    break;
   case"forest-back":
    ctx.G=null;
    ctx.err="";
    ctx.scr="lobby";
    ctx.render();
    break;
  }
 });
}
window.LunarisForestNavigation=Object.freeze({bind});
})();
