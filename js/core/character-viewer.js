(()=>{"use strict";
/* Drag horizontally on a character (marked data-rotate) to turn it: front → left → back → right. */
const ROWS=[0,2,1,3];            // sprite-sheet row for each facing: front, left, back, right
const STEP_PX=42;                // horizontal drag distance per quarter turn
const active=new WeakMap();
function paint(el,index){
 const facing=((index%4)+4)%4;
 el.dataset.turn=String(facing);
 el.style.backgroundPosition="0 "+(ROWS[facing]*100/3)+"%";
}
document.addEventListener("pointerdown",event=>{
 const el=event.target.closest("[data-rotate]");
 if(!el||event.button!==0)return;
 active.set(el,{x:event.clientX,turn:Number(el.dataset.turn)||0,pointerId:event.pointerId});
 el.classList.add("is-dragging");
 try{el.setPointerCapture(event.pointerId)}catch{}
});
document.addEventListener("pointermove",event=>{
 const el=event.target.closest("[data-rotate]");
 const state=el&&active.get(el);
 if(!state||state.pointerId!==event.pointerId)return;
 const steps=Math.trunc((event.clientX-state.x)/STEP_PX);
 if(!steps)return;
 state.turn=(((state.turn+steps)%4)+4)%4;
 state.x+=steps*STEP_PX;
 paint(el,state.turn);
});
function finish(event){
 document.querySelectorAll("[data-rotate].is-dragging").forEach(el=>{
  const state=active.get(el);
  if(!state||state.pointerId!==event.pointerId)return;
  active.delete(el);
  el.classList.remove("is-dragging");
  try{el.releasePointerCapture(event.pointerId)}catch{}
 });
}
document.addEventListener("pointerup",finish);
document.addEventListener("pointercancel",finish);
})();
