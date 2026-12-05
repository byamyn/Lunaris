(()=>{"use strict";
const {character,icon}=window.LunarisConfig;
const TABS=Object.freeze({avatars:"الافتارات",covers:"الأغلفة",characters:"الشخصيات"});
const EQUIP_KEY=Object.freeze({avatars:"lg_vault_equipped_avatar",covers:"lg_vault_equipped_cover"});
const DEFAULT_KEY=Object.freeze({avatars:"default-profile",covers:"default-profile-cover"});
const read=key=>{try{return localStorage.getItem(key)||""}catch{return""}};

function itemsFor(tab,vaultAssets){
 if(tab==="characters")return Object.keys(character.ALL).map(key=>({asset_key:key,title:character.title(key)}));
 return Array.isArray(vaultAssets?.[tab])?vaultAssets[tab]:[];
}
function equippedKey(tab,items,{profileAvatar,profileCover}){
 if(tab==="characters")return character.equipped();
 const stored=read(EQUIP_KEY[tab]);
 if(stored&&items.some(x=>x.asset_key===stored))return stored;
 const url=tab==="avatars"?profileAvatar:profileCover;
 return items.find(x=>x.imageUrl&&x.imageUrl===url)?.asset_key||(items.find(x=>x.asset_key===DEFAULT_KEY[tab])?.asset_key)||"";
}
function renderTile(tab,item,equipped,esc){
 const on=item.asset_key===equipped;
 const art=tab==="characters"?character.markup(item.asset_key,"vault-char"):`<img src="${esc(item.imageUrl)}" alt="" loading="lazy">`;
 return `<button class="vault-tile${on?" is-equipped":""}" type="button" data-a="vault-select" data-t="${tab}" data-k="${esc(item.asset_key)}" aria-pressed="${on}" aria-label="${esc(item.title||item.asset_key)}">
  <span class="vault-tile__art">${art}</span>
  ${on?`<span class="vault-tile__check" aria-label="مجهّز">${icon("check")}</span>`:""}
 </button>`;
}
const lockedTile=()=>`<div class="vault-tile is-locked" aria-disabled="true"><span class="vault-tile__art">${icon("lock")}</span><small>قريباً</small></div>`;

function renderVault({esc,vaultTab,vaultLoading,vaultError,vaultAssets,profileAvatar,profileCover,myName}){
 const tab=Object.prototype.hasOwnProperty.call(TABS,vaultTab)?vaultTab:"avatars";
 const items=itemsFor(tab,vaultAssets),equipped=equippedKey(tab,items,{profileAvatar,profileCover});
 const slots=Math.ceil(Math.max(6,items.length)/3)*3;
 const tiles=Array.from({length:slots},(_,i)=>items[i]?renderTile(tab,items[i],equipped,esc):lockedTile()).join("");
 let stats={};try{stats=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const level=Math.floor((Number(stats.p)||0)/3)+1;
 const body=tab!=="characters"&&vaultLoading?`<div class="state-note" role="status">جارٍ تحميل ${TABS[tab]}…</div>`
  :tab!=="characters"&&vaultError?`<div class="state-note state-note--error" role="alert">${esc(vaultError)}</div>`
  :`<div class="vault-grid vault-grid--${tab}">${tiles}</div>`;
 return `<section class="screen screen--vault">
  <header class="page-head page-head--row">
   <button class="btn btn--icon" type="button" data-a="back" aria-label="رجوع">${icon("back")}</button>
   <div><span class="kicker">LUNARIS · VAULT</span><h1>الخزنة</h1></div>
  </header>
  <div class="hud hud--preview" aria-label="معاينة بطاقة الملف الشخصي">
   ${profileCover?`<img class="hud__cover" src="${esc(profileCover)}" alt="" aria-hidden="true">`:""}
   <span class="hud__avatar">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="">`:esc((myName||"ل").trim().slice(0,1))}</span>
   <span class="hud__text"><b>${esc(myName||"اللاعب")}</b><small>المستوى ${level}</small></span>
  </div>
  <div class="tabs" role="tablist" aria-label="محتويات الخزنة">
   ${Object.keys(TABS).map(key=>`<button type="button" role="tab" data-a="vault-tab" data-t="${key}" aria-selected="${key===tab}">${TABS[key]}</button>`).join("")}
  </div>
  ${body}
 </section>`;
}
window.LunarisVaultPage=Object.freeze({render:renderVault});
})();
