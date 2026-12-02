(()=>{
"use strict";
function bind(onAction){
 if(typeof onAction!=="function")throw new TypeError("Lunaris click handler is required");
 document.addEventListener("click",event=>{
  const element=event.target.closest("[data-a]");
  if(!element)return;
  onAction({action:element.dataset.a,target:element.dataset.t,element,event});
 });
}
window.LunarisClickEvents=Object.freeze({bind});
})();
