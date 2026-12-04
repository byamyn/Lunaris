(()=>{
"use strict";
function bind({getAuthBusy,authController}){
 document.addEventListener("submit",event=>{
  if(event.target.id!=="auth-form")return;
  event.preventDefault();
  if(!getAuthBusy())authController.submit();
 });
}
window.LunarisFormEvents=Object.freeze({bind});
})();