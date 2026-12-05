(()=>{"use strict";

/* ---------- Roles (keys match the server: supabase/functions/lunaris-game) ---------- */
const ROLE=Object.freeze({wolf:"ذئب",villager:"قروي",seer:"عرّافة",witch:"ساحرة",hunter:"صياد",guardian:"حارس"});
const DESC=Object.freeze({
 wolf:"اخطف ضحية كل ليلة مع زميلك، واخدع القرية نهاراً. تفوز بتساوي العدد.",
 villager:"لا قوة لك إلا عقلك. ناقش وصوّت لإعدام الذئاب.",
 seer:"تكشف فريق لاعب كل ليلة: قروي أم ذئب.",
 witch:"جرعة إنقاذ وجرعة سم، مرة واحدة لكل منهما. تعرفين الضحية قبل الفجر.",
 hunter:"إذا متّ بأي طريقة تطلق رصاصة أخيرة.",
 guardian:"تحمي لاعباً آخر كل ليلة من الذئاب، وليس نفس الشخص ليلتين متتاليتين."
});

/* ---------- Playable characters: one registry shared by every screen ---------- */
const DEFAULT_CHARACTER="lunaris-original-character";
const CHARACTERS=Object.freeze({
 "lunaris-original-character":Object.freeze({title:"الشخصية الأساسية",modifier:"char--original"}),
 "lunaris-maid-character":Object.freeze({title:"الشخصية الثانية",modifier:"char--maid"})
});
const EQUIPPED_KEY="lg_vault_equipped_character";
const has=key=>Object.prototype.hasOwnProperty.call(CHARACTERS,key);
const normalize=key=>has(key)?key:DEFAULT_CHARACTER;
function readStore(key){try{return localStorage.getItem(key)||""}catch{return""}}
function writeStore(key,value){try{localStorage.setItem(key,value)}catch{}}
const character=Object.freeze({
 DEFAULT:DEFAULT_CHARACTER,
 ALL:CHARACTERS,
 has,normalize,
 equipped:()=>normalize(readStore(EQUIPPED_KEY)),
 equip(key){if(has(key))writeStore(EQUIPPED_KEY,key)},
 title:key=>CHARACTERS[normalize(key)].title,
 /* A sprite-sheet figure (4×4 frames). `rotate` lets the player drag to turn it. */
 markup(key,className="",rotate=false){
  return '<span class="char '+CHARACTERS[normalize(key)].modifier+(className?" "+className:"")+'"'+(rotate?" data-rotate":"")+' aria-hidden="true"></span>';
 }
});

/* ---------- Icons (24px stroke set) ---------- */
const ICONS={
 vault:'<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
 events:'<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
 settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
 back:'<path d="m9 18 6-6-6-6"/>',
 refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
 copy:'<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/>',
 users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
 lock:'<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
 check:'<path d="M20 6 9 17l-5-5"/>',
 plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
 sound:'<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
 mute:'<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
 book:'<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
 logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
 crown:'<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7z"/><path d="M5 20h14"/>',
 moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
 flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'
};
function icon(name,className=""){
 return '<svg class="icon'+(className?" "+className:"")+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[name]||"")+'</svg>';
}

window.LunarisConfig=Object.freeze({ROLE,DESC,character,icon});
})();
