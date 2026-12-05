(()=>{"use strict";
function bind(ctx){
 if(!ctx||typeof ctx.render!=="function")throw new TypeError("Lunaris click context is required");
 const {character}=window.LunarisConfig;
 const store={set(key,value){try{localStorage.setItem(key,value)}catch{}}};
 const roomCodeAlphabet="abcdefghjkmnpqrstuvwxyz23456789";

 function closeOverlay(){ctx.settings=false;ctx.help=false;ctx.render()}
 function notify(message){ctx.err=message;ctx.render()}

 async function saveName(name){
  try{
   const saved=await window.LunarisRooms.saveProfile(name);
   ctx.myName=saved?.display_name||name;
   store.set("lg_name",ctx.myName);
   notify("تم حفظ الاسم");
  }catch(error){
   console.warn("Profile name save failed",error);
   notify("تعذّر حفظ الاسم. حاول مرة أخرى.");
  }
 }
 function copyCode(){
  const text=ctx.code.toUpperCase();
  Promise.resolve().then(()=>navigator.clipboard.writeText(text)).then(()=>notify("تم نسخ الرمز"),()=>notify("الرمز: "+text));
 }
 function shareCode(){
  const text="انضم إلى غرفتي في Lunaris برمز "+ctx.code.toUpperCase();
  Promise.resolve().then(()=>navigator.share?navigator.share({title:"Lunaris",text}):navigator.clipboard.writeText(text).then(()=>notify("تم نسخ رسالة الدعوة"))).catch(()=>{});
 }
 function selectVaultItem(tab,key){
  if(!key)return;
  if(tab==="characters"){
   if(!character.has(key))return;
   character.equip(key);ctx.render();return;
  }
  if(tab!=="avatars"&&tab!=="covers")return;
  const item=(ctx.vaultAssets?.[tab]||[]).find(x=>x.asset_key===key);
  if(!item)return;
  store.set(tab==="avatars"?"lg_vault_equipped_avatar":"lg_vault_equipped_cover",item.asset_key);
  if(tab==="avatars")ctx.profileAvatar=item.imageUrl;else ctx.profileCover=item.imageUrl;
  ctx.render();
 }
 function createRoom(){
  const read=id=>+ctx.$("#"+id).value;
  ctx.cfg={n:read("cn"),d:read("cd"),v:read("cv"),pv:read("cp"),rr:1,fill:ctx.$("#cf").checked?1:0,pub:read("cb")};
  let code="";
  for(let i=0;i<4;i++)code+=roomCodeAlphabet[Math.floor(Math.random()*roomCodeAlphabet.length)];
  ctx.err="";ctx.roomSession.connect(code,true);
 }
 function joinByCode(){
  const code=(ctx.$("#join-code")?.value||"").trim().toLowerCase();
  if(!/^[a-z0-9]{4}$/.test(code)){notify("الرمز من ٤ أحرف أو أرقام");return}
  ctx.err="";ctx.roomSession.connect(code,false);
 }

 /* Enable "save" on the profile name field only when the name actually changed. */
 document.addEventListener("input",event=>{
  const field=event.target;
  if(field?.id!=="pn")return;
  const save=document.querySelector("[data-a=psave]");
  if(save)save.disabled=field.value.trim()===field.defaultValue.trim();
 });
 document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&(ctx.settings||ctx.help))closeOverlay();
  if(event.key==="Enter"&&event.target?.id==="pn"){document.querySelector("[data-a=psave]:not([disabled])")?.click()}
  if(event.key==="Enter"&&event.target?.id==="join-code")joinByCode();
 });

 document.addEventListener("click",event=>{
  if(event.target?.id==="ov"&&(ctx.settings||ctx.help)){closeOverlay();return}
  const element=event.target.closest("[data-a]");
  if(!element)return;
  const action=element.dataset.a,target=element.dataset.t;
  switch(action){
   case"auth-mode":ctx.authMode=ctx.authMode==="signin"?"signup":"signin";ctx.authMessage="";ctx.render();break;
   case"auth-forgot":ctx.authController.forgot();break;
   case"play":try{navigator.vibrate&&navigator.vibrate(12)}catch{}ctx.err="";ctx.scr="play";ctx.roomsLoading=false;ctx.render();ctx.refreshPlayRooms();break;
   case"refresh-rooms":ctx.refreshPlayRooms();break;
   case"jr":if(target)ctx.roomSession.connect(target,false);break;
   case"join":joinByCode();break;
   case"mk":ctx.err="";ctx.scr="create";ctx.render();break;
   case"mk2":createRoom();break;
   case"prof":ctx.err="";ctx.scr="prof";ctx.render();window.LunarisRooms.syncStats().then(()=>{if(ctx.scr==="prof")ctx.render()},()=>{});break;
   case"psave":{const name=ctx.clean(ctx.$("#pn")?.value||"");if(name)saveName(name);else notify("اكتب اسماً");break}
   case"copy":copyCode();break;
   case"share":shareCode();break;
   case"hist":ctx.scr="hist";ctx.render();break;
   case"events":ctx.err="";ctx.scr="events";ctx.render();break;
   case"vault":ctx.vaultTab="avatars";ctx.scr="vault";ctx.render();ctx.vaultController.loadVaultAssets();break;
   case"vault-tab":
    if(target==="avatars"||target==="covers"||target==="characters"){
     ctx.vaultTab=target;
     if(target==="characters")ctx.render();else ctx.vaultController.loadVaultAssets();
    }
    break;
   case"vault-select":selectVaultItem(target,element.dataset.k);break;
   case"back":ctx.scr="lobby";ctx.err="";ctx.render();break;
   case"exit":ctx.roomSession.leave();ctx.scr="lobby";ctx.err="";ctx.render();break;
   case"snd":ctx.mute=!ctx.mute;store.set("lg_mute",ctx.mute?"1":"0");ctx.render();break;
   case"help":ctx.help=true;ctx.render();break;
   case"hclose":ctx.help=false;ctx.render();break;
   case"settings":ctx.settings=true;ctx.render();break;
   case"settings-close":ctx.settings=false;ctx.render();break;
   case"settings-help":ctx.settings=false;ctx.help=true;ctx.render();break;
   case"logout":ctx.authController.logout();break;
  }
 });
}
window.LunarisClickEvents=Object.freeze({bind});
})();
