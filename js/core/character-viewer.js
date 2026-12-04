(()=>{
"use strict";
const rows=[0,2,1,3]; // front, left, back, right
const active=new WeakMap();
function paint(el,index){
 const row=rows[((index%4)+4)%4];
 el.dataset.turn=String(((index%4)+4)%4);
 el.style.backgroundPosition="0 "+(row*100/3)+"%";
}
document.addEventListener("pointerdown",event=>{
 const el=event.target.closest(".lobby-character,.profile-character");
 if(!el||event.button!==0)return;
 const state={x:event.clientX,turn:Number(el.dataset.turn)||0,pointerId:event.pointerId};
 active.set(el,state);
 el.classList.add("is-dragging");
 try{el.setPointerCapture(event.pointerId)}catch{}
});
document.addEventListener("pointermove",event=>{
 const el=event.target.closest(".lobby-character,.profile-character");
 if(!el)return;
 const state=active.get(el);
 if(!state||state.pointerId!==event.pointerId)return;
 const dx=event.clientX-state.x;
 const steps=Math.trunc(dx/42);
 if(steps){
  paint(el,state.turn+steps);
  state.turn=((state.turn+steps)%4+4)%4;
  state.x+=steps*42;
 }
});
function finish(event){
 document.querySelectorAll(".lobby-character.is-dragging,.profile-character.is-dragging").forEach(el=>{
  const state=active.get(el);
  if(!state||state.pointerId!==event.pointerId)return;
  active.delete(el);el.classList.remove("is-dragging");
  try{el.releasePointerCapture(event.pointerId)}catch{}
 });
}
document.addEventListener("pointerup",finish);
document.addEventListener("pointercancel",finish);
})();
