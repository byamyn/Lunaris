function renderVault({esc,vaultTab,vaultLoading,vaultError,vaultAssets,profileAvatar,profileCover,myName}) {
 const tab=vaultTab==="covers"?"covers":"avatars",labels={avatars:"الافتارات",covers:"الأغلفة"};
 const assets=Array.isArray(vaultAssets?.[tab])?vaultAssets[tab]:[],other=Array.isArray(vaultAssets?.[tab==="avatars"?"covers":"avatars"])?vaultAssets[tab==="avatars"?"covers":"avatars"]:[];
 const read=k=>{try{return localStorage.getItem(k)||""}catch{return""}};
 const storedEquipped=read(tab==="avatars"?"lg_vault_equipped_avatar":"lg_vault_equipped_cover");
 const equipped=storedEquipped||(tab==="avatars"?(assets.find(x=>x.imageUrl===profileAvatar)?.asset_key||assets.find(x=>x.asset_key==="default-profile")?.asset_key||""):(assets.find(x=>x.imageUrl===profileCover)?.asset_key||assets.find(x=>x.asset_key==="default-profile-cover")?.asset_key||""));
 const selected=read(tab==="avatars"?"lg_vault_preview_avatar":"lg_vault_preview_cover")||equipped||assets[0]?.asset_key||"";
 const chosen=assets.find(x=>x.asset_key===selected)||assets.find(x=>x.asset_key===equipped)||assets[0]||null;
 const avKey=read("lg_vault_preview_avatar")||read("lg_vault_equipped_avatar"),cvKey=read("lg_vault_preview_cover")||read("lg_vault_equipped_cover");
 const avList=tab==="avatars"?assets:other,cvList=tab==="covers"?assets:other;
 const avatar=avList.find(x=>x.asset_key===avKey)||avList.find(x=>x.asset_key==="default-profile")||avList[0];
 const cover=cvList.find(x=>x.asset_key===cvKey)||cvList.find(x=>x.asset_key==="default-profile-cover")||cvList[0];
 const avatarUrl=(tab==="avatars"?(chosen?.imageUrl||profileAvatar):(avatar?.imageUrl||profileAvatar))||"",coverUrl=cover?.imageUrl||"";
 let stats={};try{stats=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const level=Math.floor((Number(stats.p)||0)/3)+1,total=Math.max(8,assets.length),selectedIndex=Math.max(0,assets.findIndex(x=>x.asset_key===selected)),count=assets.length?Math.min(selectedIndex+1,total):0;
 const cards=Array.from({length:total},(_,i)=>assets[i]||null).map((item,i)=>{
  if(!item){const condition=i%2?"افتح بالفوز 10 مرات":"يُفتح عند المستوى 5";return '<article class="vault-item is-locked" aria-disabled="true"><div class="vault-item-art"><span class="vault-lock" aria-hidden="true"></span><span class="vault-lock-caption">مقفل</span></div><strong>عنصر قادم</strong><small>'+condition+'</small></article>'}
  const on=item.asset_key===equipped,active=item.asset_key===selected;
  return '<button class="vault-item'+(active?" is-selected":"")+(on?" is-equipped":"")+'" type="button" data-a="vault-select" data-t="'+tab+'" data-k="'+esc(item.asset_key)+'" aria-pressed="'+active+'"><span class="vault-item-art"><img src="'+esc(item.imageUrl)+'" alt="'+esc(item.title||item.asset_key)+'" loading="lazy">'+(on?'<span class="vault-check" aria-label="مجهز">✓</span>':"")+'</span><strong>'+esc(item.title||item.asset_key)+'</strong><small class="'+(on?"vault-status-equipped":"")+'">'+(on?"مُجهَّز":"اضغط للتجهيز")+'</small></button>';
 }).join("");
 const content=vaultLoading?'<div class="vault-state" role="status">جارٍ تحميل '+labels[tab]+'…</div>':vaultError?'<div class="vault-state vault-error" role="alert">'+esc(vaultError)+'</div>':'<div class="vault-assets vault-assets-'+tab+'" role="list">'+cards+'</div>';
 const equippedNow=!!chosen&&chosen.asset_key===equipped;
 return '<section class="hero vault-screen"><header class="vault-heading"><button class="vault-back-icon" type="button" data-a="back" aria-label="رجوع"><span aria-hidden="true">‹</span></button><h1>الخزنة</h1><p>مقتنياتك البصرية داخل اللعبة</p></header><section class="vault-preview" aria-label="معاينة ملف اللاعب"><div class="vault-preview-cover"'+(coverUrl?' style="background-image:url(&quot;'+esc(coverUrl)+'&quot;)"':"")+'></div><div class="vault-preview-shade"></div><div class="vault-preview-player">'+(avatarUrl?'<img class="vault-preview-avatar" src="'+esc(avatarUrl)+'" alt="">':'<span class="vault-preview-avatar vault-avatar-fallback"></span>')+'<div class="vault-preview-meta"><strong>'+esc(myName||"اللاعب")+'</strong><span>المستوى '+level+'</span><i><b style="width:'+Math.round(((Number(stats.p)||0)%3)/3*100)+'%"></b></i></div><span class="vault-preview-caption">معاينة ملفك الآن</span></div></section><div class="vault-tabs" role="tablist" aria-label="محتويات الخزنة"><button type="button" role="tab" data-a="vault-tab" data-t="avatars" aria-selected="'+(tab==="avatars")+'">الافتارات</button><button type="button" role="tab" data-a="vault-tab" data-t="covers" aria-selected="'+(tab==="covers")+'">الأغلفة</button></div><div class="vault-collection-head"><h2>'+labels[tab]+'</h2><span>'+count+' من '+total+'</span></div>'+content+'<div class="vault-action-bar"><button type="button" class="vault-equip-button" data-a="vault-equip" data-t="'+tab+'" '+(equippedNow?"disabled":"")+'>'+(equippedNow?"مُجهَّز ✓":"تجهيز")+'</button></div></section>';
}
window.LunarisVaultPage=Object.freeze({render:renderVault});
