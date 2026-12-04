(()=>{
"use strict";
function bind(ctx){
 if(!ctx||typeof ctx.render!=="function")throw new TypeError("Lunaris click context is required");
 document.addEventListener("pointerdown",event=>{
  const field=event.target;
  if(field instanceof HTMLInputElement&&field.id==="pn"){
   field.readOnly=false;
   try{field.focus({preventScroll:true})}catch{field.focus()}
  }
 },true);
 document.addEventListener("touchend",event=>{
  const field=event.target;
  if(field instanceof HTMLInputElement&&field.id==="pn"){
   field.readOnly=false;
   try{field.focus({preventScroll:true})}catch{field.focus()}
  }
 },{capture:true,passive:true});
 document.addEventListener("input",event=>{
  const field=event.target;
  if(field&&field.id==="pn"){
   const save=document.querySelector("[data-a=psave]");
   if(save)save.disabled=field.value.trim()===field.defaultValue.trim();
  }
 });
 document.addEventListener("click",event=>{
  const element=event.target.closest("[data-a]");
  if(!element)return;
  const a=element.dataset.a,t=element.dataset.t,el=element;
  if(["pick","vote","wolf","confirm","witch","abstain"].includes(a))ctx.sfx.tap();
    switch(a){
    case"auth-mode":ctx.authMode=ctx.authMode==="signin"?"signup":"signin";ctx.authMessage="";ctx.render();break;
    case"auth-forgot":ctx.authController.forgot();break;
    case"rename":ctx.scr="login";ctx.err="";ctx.render();break;
    case"play":try{navigator.vibrate&&navigator.vibrate(12)}catch{}ctx.err="";ctx.scr="play";ctx.roomsLoading=false;ctx.render();break;
    case"refresh-rooms":ctx.refreshPlayRooms();break;
    
    case"jr":if(t)ctx.roomSession.connect(t,false);break;
    case"prof":ctx.err="";ctx.scr="prof";ctx.render();break;
    case"psave":{const x=ctx.clean(ctx.$("#pn").value);if(x){ctx.myName=x;try{localStorage.setItem("lg_name",x)}catch{}ctx.err="تم الحفظ"}else ctx.err="اكتب اسماً";ctx.render();break}
    case"copy":try{navigator.clipboard.writeText(ctx.code.toUpperCase());ctx.err="تم نسخ الرمز"}catch{ctx.err="الرمز: "+ctx.code.toUpperCase()}ctx.render();break;
    case"share":{const tx="انضم إلى غرفتي في Lunaris برمز "+ctx.code.toUpperCase();try{navigator.share?navigator.share({title:"Lunaris",text:tx}):navigator.clipboard.writeText(tx)}catch{}break}
    case"hist":ctx.scr="hist";ctx.render();break;
    case"events":ctx.err="";ctx.scr="events";ctx.render();break;
    case"vault":ctx.vaultTab="avatars";ctx.scr="vault";ctx.render();ctx.vaultController.loadVaultAssets();break;
    case"vault-tab":if(t==="avatars"||t==="covers"||t==="characters"){ctx.vaultTab=t;if(t==="characters")ctx.render();else ctx.vaultController.loadVaultAssets()}break;
    case"vault-select":{if(!el.dataset.k)break;if(t==="characters"){const key=el.dataset.k;if(!["lunaris-original-character","lunaris-maid-character"].includes(key))break;try{localStorage.setItem("lg_vault_equipped_character",key);localStorage.setItem("lg_vault_preview_character",key)}catch{}ctx.render();break}if(t==="avatars"||t==="covers"){const tab=t,items=ctx.vaultAssets?.[tab]||[],item=items.find(x=>x.asset_key===el.dataset.k);if(!item)break;try{localStorage.setItem(tab==="avatars"?"lg_vault_equipped_avatar":"lg_vault_equipped_cover",item.asset_key);localStorage.setItem(tab==="avatars"?"lg_vault_preview_avatar":"lg_vault_preview_cover",item.asset_key)}catch{}if(tab==="avatars")ctx.profileAvatar=item.imageUrl;else ctx.profileCover=item.imageUrl;ctx.render()}break;}
    case"back":ctx.scr="lobby";ctx.err="";ctx.render();break;
    case"mk":ctx.err="";ctx.scr="create";ctx.render();break;
    case"mk2":{ctx.cfg={n:+ctx.$("#cn").value,d:+ctx.$("#cd").value,v:+ctx.$("#cv").value,pv:+ctx.$("#cp").value,rr:1,fill:+ctx.$("#cf").value,pub:+ctx.$("#cb").value};const al="abcdefghjkmnpqrstuvwxyz23456789";let c="";for(let i=0;i<4;i++)c+=al[Math.floor(Math.random()*al.length)];ctx.err="";ctx.roomSession.connect(c,true);break}
    case"join":{const field=ctx.$("#join-code");const c=(field?.value||"").trim().toLowerCase();if(!/^[a-z0-9]{4}$/i.test(c)){ctx.err="الرمز من ٤ أحرف أو أرقام";ctx.render();break}ctx.err="";ctx.roomSession.connect(c,false);break}
    case"solo":ctx.err="نمط المباراة المحلي القديم متوقف؛ الدخول الحالي يتم عبر خريطة الغابة.";ctx.render();break;
    case"exit":ctx.roomSession.leave();ctx.G=null;ctx.scr="lobby";ctx.err="";ctx.render();break;
    case"go":ctx.err="بدء المباريات بالنظام القديم متوقف حالياً. خريطة الغابة هي مسار اللعب الحالي.";ctx.render();break;
    case"snd":ctx.mute=!ctx.mute;try{localStorage.setItem("lg_mute",ctx.mute?"1":"0")}catch{}ctx.render();break;
    case"help":ctx.help=true;ctx.render();break;case"hclose":ctx.help=false;ctx.render();break;
    case"settings":ctx.settings=true;ctx.render();break;case"settings-close":ctx.settings=false;ctx.render();break;case"settings-help":ctx.settings=false;ctx.help=true;ctx.render();break;case"logout":ctx.authController.logout();break;
  }
 });
}
window.LunarisClickEvents=Object.freeze({bind});
})();
