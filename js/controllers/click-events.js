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
    case"play":try{navigator.vibrate&&navigator.vibrate(12)}catch{}ctx.err="";ctx.scr="play";ctx.roomsLoading=false;ctx.render();ctx.refreshPlayRooms();break;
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
    case"vault-select":if((t==="avatars"||t==="covers")&&el.dataset.k){try{localStorage.setItem(t==="avatars"?"lg_vault_preview_avatar":"lg_vault_preview_cover",el.dataset.k)}catch{}ctx.render()}else if(t==="characters"&&el.dataset.k){try{localStorage.setItem("lg_vault_preview_character",el.dataset.k)}catch{}ctx.render()}break;
    case"vault-equip":{if(t==="characters"){try{localStorage.setItem("lg_vault_equipped_character","lunaris-original-character");localStorage.setItem("lg_vault_preview_character","lunaris-original-character")}catch{}ctx.render();break}const tab=t==="covers"?"covers":"avatars",items=ctx.vaultAssets?.[tab]||[];let key="";try{key=localStorage.getItem(tab==="avatars"?"lg_vault_preview_avatar":"lg_vault_preview_cover")||localStorage.getItem(tab==="avatars"?"lg_vault_equipped_avatar":"lg_vault_equipped_cover")||""}catch{}const item=items.find(x=>x.asset_key===key);if(item){try{localStorage.setItem(tab==="avatars"?"lg_vault_equipped_avatar":"lg_vault_equipped_cover",item.asset_key);localStorage.setItem(tab==="avatars"?"lg_vault_preview_avatar":"lg_vault_preview_cover",item.asset_key)}catch{}if(tab==="avatars")ctx.profileAvatar=item.imageUrl;else ctx.profileCover=item.imageUrl;ctx.render()}break;}
    case"back":ctx.scr="lobby";ctx.err="";ctx.render();break;
    case"mk":ctx.err="";ctx.scr="create";ctx.render();break;
    case"mk2":{ctx.cfg={n:+ctx.$("#cn").value,d:+ctx.$("#cd").value,v:+ctx.$("#cv").value,pv:+ctx.$("#cp").value,rr:1,fill:+ctx.$("#cf").value,pub:+ctx.$("#cb").value};const al="abcdefghjkmnpqrstuvwxyz23456789";let c="";for(let i=0;i<4;i++)c+=al[Math.floor(Math.random()*al.length)];ctx.err="";ctx.roomSession.connect(c,true);break}
    case"join":{const field=ctx.$("#join-code");const c=(field?.value||"").trim().toLowerCase();if(!/^[a-z0-9]{4}$/i.test(c)){ctx.err="الرمز من ٤ أحرف أو أرقام";ctx.render();break}ctx.err="";ctx.roomSession.connect(c,false);break}
    case"solo":ctx.HOST=true;ctx.ME="me";ctx.ROST=[{id:ctx.ME,name:ctx.myName}];ctx.cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1};ctx.scr="wait";ctx.err="";ctx.render();break;
    case"exit":ctx.roomSession.leave();ctx.G=null;ctx.scr="lobby";ctx.err="";ctx.render();break;
    case"go":{if(ctx.remote){if(!ctx.HOST)break;window.LunarisRooms.request("start").catch(e=>{ctx.err=e.message==="need_6_to_18_players"?"تحتاج الغرفة إلى 6 لاعبين على الأقل.":"تعذر بدء المباراة";ctx.render()});break}if(!ctx.HOST)break;const hs=ctx.ROST.map(r=>({id:r.id,name:r.name})),tot=ctx.cfg.fill?Math.max(ctx.cfg.n,hs.length):hs.length;if(tot<6||tot>18)break;
      const used=new Set(hs.map(p=>p.name)),bn=ctx.NAMES.filter(x=>!used.has(x)).sort(()=>Math.random()-.5),ps=[...hs];for(let i=0;ps.length<tot;i++)ps.push({id:"bot_"+i,name:bn[i]});
      ctx.G=ctx.createGame({players:ps,now:Date.now()+7000,rng:Math.random,settings:{discussionMs:ctx.cfg.d*1000,voteMs:ctx.cfg.v*1000,publicVotes:!!ctx.cfg.pv,revealRoles:!!ctx.cfg.rr}});
      ctx.rs();ctx.scr="game";ctx.reveal=true;ctx.render();setTimeout(()=>ctx.gameLoop.loop(),500);break}
    case"sh":ctx.sheet=ctx.sheet===t?"":t;ctx.render();break;case"shx":ctx.sheet="";ctx.render();break;
    case"flip":el.classList.add("open");ctx.$("#rok").hidden=false;break;
    case"rok":ctx.reveal=false;ctx.render();ctx.gameLoop.loop();break;
    case"snd":ctx.mute=!ctx.mute;try{localStorage.setItem("lg_mute",ctx.mute?"1":"0")}catch{}ctx.render();break;
    case"help":ctx.help=true;ctx.render();break;case"hclose":ctx.help=false;ctx.render();break;
    case"settings":ctx.settings=true;ctx.render();break;case"settings-close":ctx.settings=false;ctx.render();break;case"settings-help":ctx.settings=false;ctx.help=true;ctx.render();break;case"logout":ctx.authController.logout();break;
    case"again":if(ctx.remote){ctx.roomSession.leave();ctx.G=null;ctx.scr="lobby";ctx.err="";ctx.render();break}ctx.G=null;ctx.scr="lobby";ctx.render();break;
    case"pick":ctx.pick=ctx.pick===t?null:t;ctx.render();break;
    case"confirm":{const k=ctx.pr().prompt.kind,ty={guard:"GUARD",seer:"SEER",hunter:"HUNTER_SHOOT"}[k];if(ctx.pick&&ty)ctx.act({type:ty,actor:ctx.ME,target:ctx.pick});break}
    case"pass":ctx.act({type:ctx.pr().prompt.kind==="guard"?"GUARD":"SEER",actor:ctx.ME,target:null});break;
    case"wolf":ctx.act({type:"WOLF_VOTE",actor:ctx.ME,target:t});break;
    case"wsave":ctx.wsave=!ctx.wsave;ctx.render();break;
    case"witch":ctx.act({type:"WITCH",actor:ctx.ME,save:ctx.wsave,poison:ctx.pick});break;
    case"vote":ctx.act({type:"VOTE",actor:ctx.ME,target:ctx.pr().myVote===t?null:t});break;
    case"abstain":ctx.act({type:"VOTE",actor:ctx.ME,target:null});break;
    case"tovote":ctx.say=null;if(ctx.remote){window.LunarisRooms.request("skip").catch(e=>{ctx.err="تعذر تقديم التصويت";ctx.render()});break}if(ctx.HOST)ctx.skip.add(ctx.ME);break;
  }
 });
}
window.LunarisClickEvents=Object.freeze({bind});
})();
