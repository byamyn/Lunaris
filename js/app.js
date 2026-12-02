(()=>{
"use strict";
const { createGame, applyAction, viewFor, canGuardTarget } = window.LunarisEngine;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const { ROLE, DESC, NAMES, RI } = window.LunarisConfig;
let ME="me",app=$("#app"),ov=$("#ov");
let remote=false,remoteStarted=false;
let G=null,chat=[],heat={},pick=null,say=null,wsave=false,reveal=false,help=false,running=false,talked=-1,ballots={},voteNote=null,notes=[],suspects=new Set(),seerSus=null,prevDead=new Set(),lastPh=null,fresh=[],rec=false,mute=false;try{mute=localStorage.getItem("lg_mute")==="1"}catch{}
let authMode="signin",authBusy=false,authMessage="",settings=false,profileAvatar="";
let HOST=true,ROST=[],scr="login",code="",cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1,pub:0},myName="",skip=new Set(),err="",joined=false,net=false,rooms=[],roomsLoading=false,sheet="",lastVN="",pph="",lastK="",lastT=0,wl=0,wc=[],dc=[],vaultTab="avatars",vaultAssets=[],vaultLoading=false,vaultError="",vaultLoadToken=0;try{myName=localStorage.getItem("lg_name")||"";localStorage.removeItem("lg_av")}catch{}
const vib=p=>{try{!mute&&navigator.vibrate&&navigator.vibrate(p)}catch{}};

const isH=id=>!String(id).startsWith("bot_");
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),rnd=a=>a[Math.floor(Math.random()*a.length)];
const pr=()=>remote?G:viewFor(G,ME),nm=id=>esc(G.players.find(p=>p.id===id).name),rl=id=>G.players.find(p=>p.id===id).role;
const alive=()=>G.players.filter(p=>p.alive),aids=()=>alive().map(p=>p.id),bots=r=>alive().filter(p=>!isH(p.id)&&(!r||p.role===r));
const sfx = window.LunarisAudio.create(() => mute);
function stat(w){try{const hh=JSON.parse(localStorage.getItem("lg_hist")||"[]");hh.unshift({t:Date.now(),r:G?G.players.find(p=>p.id===ME).role:"",w:!!w});localStorage.setItem("lg_hist",JSON.stringify(hh.slice(0,30)));const s=JSON.parse(localStorage.getItem("lg_stats")||"{}");s.p=(s.p||0)+1;if(w)s.w=(s.w||0)+1;localStorage.setItem("lg_stats",JSON.stringify(s))}catch{}}
function summarize(){const g={},ab=[];for(const[v,x]of Object.entries(ballots)){if(x)(g[x]=g[x]||[]).push(nm(v));else ab.push(nm(v))}
  const rows=Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([x,vs])=>G.settings.publicVotes?`${nm(x)} ← ${vs.join("، ")}`:`${nm(x)}: ${vs.length} صوت`);if(ab.length)rows.push("امتنع: "+ab.join("، "));
  voteNote=rows;notes.push(...rows);ballots={}}
function dispatch(a){const before=G.phase;const nw=Date.now(),r=applyAction(G,a,a.type==="TIMEOUT"?Math.max(nw,G.deadline||0):nw);if(!r.ok){console.warn(a.type,r.error);return false}G=r.state;
  if(a.type==="VOTE")ballots[a.actor]=a.target;
  if((before==="VOTE"||before==="REVOTE")&&G.phase!==before)summarize();
  else if((G.phase==="VOTE"||G.phase==="REVOTE")&&G.phase!==before)ballots={};
  return true}
const accuse=(id,n=1)=>{heat[id]=(heat[id]||0)+n};

function botNight(){
  const ph=G.phase;
  if(ph==="NIGHT_GUARD")for(const b of bots("guard")){if(G.done.includes(b.id))continue;const ok=aids().filter(id=>canGuardTarget(id,G.guard.last,aids()));dispatch({type:"GUARD",actor:b.id,target:seerSus&&ok.includes(seerSus)&&Math.random()<.5?seerSus:rnd(ok)})}
  if(ph==="NIGHT_SEER")for(const b of bots("seer")){if(G.done.includes(b.id))continue;const k=G.seerChecks.map(c=>c.target),c=aids().filter(id=>id!==b.id&&!k.includes(id));dispatch({type:"SEER",actor:b.id,target:c.length?rnd(c):null})}
  if(ph==="NIGHT_WOLVES"){
    const ws=bots("wolf"),hw=G.players.some(p=>isH(p.id)&&p.alive&&p.role==="wolf");
    let t=Object.values(G.wolfVotes)[0];
    if(!t){if(hw)return;const non=alive().filter(p=>p.role!=="wolf").map(p=>p.id),sus=non.filter(id=>suspects.has(id));t=sus.length&&Math.random()<.6?rnd(sus):rnd(non)}
    for(const b of ws)if(!G.wolfVotes[b.id])dispatch({type:"WOLF_VOTE",actor:b.id,target:t})
  }
  if(ph==="NIGHT_WITCH")for(const b of bots("witch")){if(G.done.includes(b.id))continue;const v=G.wolfTarget,save=!!v&&!G.witch.saveUsed&&Math.random()<.6,po=!G.witch.poisonUsed&&G.night>=3&&Math.random()<.25?rnd(aids().filter(id=>id!==b.id)):null;dispatch({type:"WITCH",actor:b.id,save,poison:po})}
}
function pend(){return pendN()>0}
function pendN(){const ph=G.phase;return G.players.filter(p=>{if(!isH(p.id))return false;const pm=viewFor(G,p.id).prompt;if(!pm)return false;
  if(ph==="NIGHT_WOLVES")return pm.kind==="wolves"&&!G.wolfVotes[p.id];
  if(ph.startsWith("NIGHT_"))return pm.kind!=="sleep"&&!pm.done;
  if(ph==="VOTE"||ph==="REVOTE")return pm.kind==="vote"&&!pm.done;
  return ph==="HUNTER_SHOT"&&pm.kind==="hunter"}).length}
function botVote(b){
  const p=viewFor(G,b.id).prompt;if(!p||p.kind!=="vote")return;
  const pool=p.targets;let t;
  if(b.role==="wolf"){const n=pool.filter(id=>rl(id)!=="wolf");t=rnd(n.length?n:pool);const h=n.slice().sort((x,y)=>(heat[y]||0)-(heat[x]||0))[0];if(h&&Math.random()<.4)t=h}
  else{const known=(viewFor(G,b.id).seerChecks||[]).filter(c=>c.team==="wolves"&&pool.includes(c.target));
    if(known.length)t=known[0].target;else{const h=pool.slice().sort((x,y)=>(heat[y]||0)-(heat[x]||0))[0];t=h&&(heat[h]||0)>0&&Math.random()<.6?h:rnd(pool)}}
  dispatch({type:"VOTE",actor:b.id,target:t})
}
async function botTalk(){
  const speakers=bots().sort(()=>Math.random()-.5).slice(0,Math.min(4,bots().length));
  for(const b of speakers){
    await sleep(750);if(!G)return;
    const others=alive().filter(p=>p.id!==b.id),kn=(viewFor(G,b.id).seerChecks||[]).find(c=>c.team==="wolves"&&G.players.find(p=>p.id===c.target).alive);
    let text;
    if(kn){text=`أكاد أجزم أن ${G.players.find(p=>p.id===kn.target).name} ذئب.`;accuse(kn.target,2);seerSus=b.id;suspects.add(b.id)}
    else if(b.role==="wolf"&&G.night>=2&&Math.random()<.15){const t=rnd(others.filter(p=>p.role!=="wolf"));text=`أنا العرّافة، وكشفتُ أن ${t.name} ذئب!`;accuse(t.id,2)}
    else if(Math.random()<.68){const pool=b.role==="wolf"?others.filter(p=>p.role!=="wolf"):others,t=rnd(pool.length?pool:others);text=rnd([`أشعر أن ${t.name} يخفي شيئاً.`,`${t.name} هادئ أكثر من اللازم!`,`لا أثق بـ${t.name}، تصرفاته غريبة.`,`أصوّت ضد ${t.name} اليوم.`]);accuse(t.id)}
    else text=rnd(["أنا قروي بريء، صدقوني.","لا تتسرّعوا، فكّروا جيداً قبل التصويت.","الذئاب تحب الفوضى، لنرتب أفكارنا."]);
    post(b.name,text);say=b.id;tone(520,.06);render()
  }
}
async function botReply(x,who){
  const named=G.players.filter(p=>!isH(p.id)&&p.alive&&x.includes(p.name));
  if(named.some(p=>p.role==="wolf"))suspects.add(ME);
  const t=named[0];if(!t)return;await sleep(700);if(!G||G.phase!=="DISCUSSION")return;
  const me=who||"";
  post(t.name,rnd([`لماذا تتهمني يا ${me}؟ أنا بريء!`,`هذا اتهام بلا دليل يا ${me}.`,"أنا؟! الذئب ليس أنا، فكّروا مجدداً."]));say=t.id;render();
  const ally=bots().filter(b=>b.id!==t.id);
  if(ally.length&&Math.random()<.6){await sleep(800);if(!G||G.phase!=="DISCUSSION")return;const a=rnd(ally),ag=Math.random()<.5;
    post(a.name,ag?`فعلاً، ${t.name} يتصرف بغرابة.`:`${t.name} لا يبدو لي ذئباً، لنهدأ.`);if(ag)accuse(t.id,1);else heat[t.id]=Math.max(0,(heat[t.id]||0)-1);say=a.id;render()}
  say=null;render()}
const wait=async(ms,c)=>{const end=Date.now()+ms,ph=G.phase;while(G&&G.phase===ph&&Date.now()<end&&!c())await sleep(250)};
const left=()=>Math.max(0,(G.deadline||0)-Date.now());
async function loop(){
  if(remote||running||!G||!HOST)return;running=true;
  try{for(;;){
    const ph=G.phase;
    if(ph==="GAME_OVER"){render();break}
    if(ph.startsWith("NIGHT_")){botNight();render();if(pend())await wait(left(),()=>!pend());else await sleep(800);if(G.phase!==ph)continue;if(!dispatch({type:"TIMEOUT"}))break;continue}
    if(ph==="DAWN"){render();await sleep(Math.min(G.settings.dawnMs,4000));if(G.phase===ph&&!dispatch({type:"TIMEOUT"}))break;continue}
    if(ph==="DISCUSSION"){skip=new Set();render();if(talked!==G.night){talked=G.night;botTalk()}
      await wait(left(),()=>G.players.filter(p=>p.alive&&isH(p.id)).every(p=>skip.has(p.id)));
      if(G.phase===ph&&!dispatch({type:"TIMEOUT"}))break;continue}
    if(ph==="VOTE"||ph==="REVOTE"){for(const b of bots())if(G.phase===ph&&!G.done.includes(b.id))botVote(b);if(G.phase!==ph)continue;render();await wait(left(),()=>!pend());if(G.phase===ph&&!dispatch({type:"TIMEOUT"}))break;continue}
    if(ph==="HUNTER_SHOT"){render();const h=G.hunterQueue[0];if(isH(h))await wait(left(),()=>false);else await sleep(1300);
      if(G.phase===ph){if(isH(h))dispatch({type:"TIMEOUT"});else dispatch({type:"HUNTER_SHOOT",actor:h,target:rnd(aids().filter(id=>id!==h))})}continue}
    break
  }}finally{running=false}
}
async function initLB(){err="";rooms=[];scr="rooms";render();try{await ensureRemote();if(remote){render();return}const r=await window.LunarisRooms.request("list");rooms=(r.rooms||[]).map(x=>({c:x.code,h:x.hostName,n:x.playerCount,cap:x.maxPlayers}));render()}catch(e){err=e.message==="anonymous_auth_disabled"?"فعّل تسجيل الدخول المجهول في Supabase حتى يتمكن اللاعبون من دخول الغرف.":"تعذّر تحميل الغرف العامة";render()}}

function playRoomsMarkup(){
 const head='<div class="public-rooms-head"><strong>الغرف العامة</strong><button class="btn public-refresh" type="button" data-a="refresh-rooms" '+(roomsLoading?'disabled':'')+'>'+(roomsLoading?'جارٍ التحديث…':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg> تحديث')+'</button></div>';
 if(roomsLoading)return head+'<p class="mute public-rooms-empty">جارٍ تحميل الغرف…</p>';
 if(!rooms.length)return head+'<p class="mute public-rooms-empty">لا توجد غرف عامة متاحة حالياً.</p>';
 const list=rooms.slice(0,5).map(r=>{const c=String(r.c||'').replace(/[^a-z0-9]/gi,'').slice(0,4),full=(+r.n)>=(+r.cap);return '<li><b>'+esc(String(r.h||'').slice(0,14))+' <span class="public-room-count">'+(Number(r.n)||0)+'/'+(Number(r.cap)||0)+'</span></b>'+(full?'<span class="tag">ممتلئة</span>':'<button class="btn public-join" type="button" data-a="jr" data-t="'+c+'">انضم</button>')+'</li>'}).join('');
 return head+'<ul class="pl public-rooms-list">'+list+'</ul>';
}
async function refreshPlayRooms(){
 if(roomsLoading)return;
 roomsLoading=true;err='';rooms=[];render();
 try{
  await ensureRemote();
  if(remote){roomsLoading=false;render();return}
  const r=await window.LunarisRooms.request('list');
  rooms=(r.rooms||[]).map(x=>({c:x.code,h:x.hostName,n:x.playerCount,cap:x.maxPlayers})).slice(0,5);
 }catch(e){err=e.message==='anonymous_auth_disabled'?'فعّل تسجيل الدخول المجهول في Supabase حتى تتمكن من استعراض الغرف.':'تعذّر تحديث الغرف العامة'}
 finally{roomsLoading=false;render()}
}

function post(n,x){chat.push({n,t:x})}
function hear(x,n){if(!G)return;for(const p of G.players)if(!isH(p.id)&&p.alive&&x.includes(p.name))accuse(p.id,2);botReply(x,n)}
function rs(){sheet="";lastVN="";pph="";chat=[];wc=[];dc=[];heat={};talked=-1;pick=null;ballots={};voteNote=null;notes=[];suspects=new Set();seerSus=null;prevDead=new Set();lastPh=null;rec=false;fresh=[];skip=new Set()}
const clean=s=>String(s||"").replace(/[<>&"']/g,"").trim().slice(0,14);
function leave(){if(remote){void window.LunarisRooms.request("leave").catch(()=>{});G=null;ROST=[];remote=false;remoteStarted=false;HOST=true;joined=false;return}HOST=true;joined=false}
async function ensureRemote(){
 if(remote&&window.LunarisRooms?.ready)return;
 await window.LunarisRooms.init(data=>{applyRemoteState(data)},connected=>{net=!connected;render()});
 ME=window.LunarisRooms.user.id;
 if(!remote){remote=true;try{const resumed=await window.LunarisRooms.request("resume");code=resumed.code||code;remoteStarted=true;scr="wait";}catch{remote=false}}
}
async function connect(c,host){
 try{await ensureRemote();if(remote){render();return}remote=true;remoteStarted=false;G=null;ROST=[];HOST=host;code=c;err="";scr="wait";render();
  const event=host?"create":"join";
  const payload=host?{name:myName,discussionSec:cfg.d,voteSec:cfg.v,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr,public:!!cfg.pub,fillBots:!!cfg.fill,playerCount:cfg.n}:{code:c,name:myName};
  const result=await window.LunarisRooms.request(event,payload);code=result.code||c;
 }catch(e){console.error("Lunaris room connection failed",e);remote=false;G=null;err=e.message==="room_not_found"?"لم يتم العثور على الغرفة بهذا الرمز":e.message==="anonymous_auth_disabled"?"يجب تفعيل الدخول المجهول في Supabase أولاً":"تعذّر الاتصال بالغرفة: "+e.message;scr="lobby";render()}
}
function applyRemoteState(data){
 if(!remote)return;
 const room=data.room||null;
 if(!room){G=null;ROST=[];HOST=true;remoteStarted=false;scr="lobby";render();return}
 code=room.code;HOST=room.hostId===ME;ROST=(room.members||[]).map(m=>({id:m.id,name:m.name}));
 cfg={...cfg,d:room.settings?.discussionSec||120,v:room.settings?.voteSec||45,pv:room.settings?.publicVotes?1:0,rr:room.settings?.revealRoles?1:0,pub:room.settings?.public?1:0,n:room.settings?.playerCount||cfg.n,fill:room.settings?.fillBots?1:0};
 const next=data.view||null;
 if(next&&!G){rs();reveal=true;remoteStarted=true}
 if(next){G=next;scr="game"}else{G=null;scr="wait"}
 skip=new Set(data.skipVotes||[]);chat=(data.chat||[]).map(m=>({n:m.name,t:m.text}));wc=(data.wolfChat||[]).map(m=>({n:m.name,t:m.text}));dc=(data.deadChat||[]).map(m=>({n:m.name,t:m.text}));
 render();
}
function act(a){if(remote){void window.LunarisRooms.request("action",{action:a}).catch(e=>{err="تعذر تنفيذ الحركة: "+e.message;render()});pick=null;wsave=false;return}const k=a.type+(a.target||"");if(k===lastK&&Date.now()-lastT<700)return;lastK=k;lastT=Date.now();pick=null;wsave=false;if(HOST&&dispatch(a)){render();loop()}}

/* ───── views ───── */
const line=(v,e)=>{switch(e.kind){
  case"dawn":return e.peaceful?"طلع الفجر وعاشت القرية ليلة هادئة.":"طلع الفجر على خبر مؤلم…";
  case"death":return`${nm(e.id)} (${ROLE[e.role]}) ${{night:"قُتل في الليل",execution:"أُعدم بقرار القرية",hunter:"سقط برصاصة الصياد",left:"انسحب"}[e.reason]}.`;
  case"revote":return`تعادلت الأصوات: إعادة التصويت بين ${e.candidates.map(nm).join(" و")}.`;
  case"no_execution":return"لا إعدام اليوم.";case"hunter_skipped":return"الصياد لم يطلق رصاصته.";
  case"game_over":return`انتهت اللعبة: فاز ${e.winner==="wolves"?"الذئاب":"القرويون"}.`;default:return""}};
const grid=(ids,sel,a)=>`<div class="grid">${ids.map(id=>`<button class="t" data-a="${a}" data-t="${id}" aria-pressed="${sel===id}">${nm(id)}</button>`).join("")}</div>`;
const ok=(l,x="")=>`<button class="btn go" data-a="confirm" ${pick?"":"disabled"} ${x}>${l}</button>`;
async function loadVaultAssets(){
 const token=++vaultLoadToken,category=vaultTab==="avatars"?"avatar":"cover";
 vaultLoading=true;vaultError="";vaultAssets=[];render();
 try{
  const items=await window.LunarisRooms.listAssets(category);
  if(token!==vaultLoadToken)return;
  vaultAssets=items;
 }catch(error){
  if(token!==vaultLoadToken)return;
  vaultError=error.message||"تعذر تحميل الصور.";
 }finally{
  if(token===vaultLoadToken){vaultLoading=false;render()}
 }
}
function home(){
  const e=err?'<p class="mute sm" style="color:var(--blood)">'+esc(err)+'</p>':"";
  if(scr==="login")return window.LunarisAuthPage.render({esc,authMode,authBusy,authMessage});
  if(scr==="lobby")return window.LunarisHomePage.renderLobby({sv,esc,profileAvatar,myName,err});
  if(scr==="play")return window.LunarisHomePage.renderPlay({e,playRoomsMarkup});
  if(scr==="rooms")return window.LunarisRoomsPage.renderList({e,rooms,esc});
  if(scr==="create")return window.LunarisRoomsPage.renderCreate({e,cfg});
  if(scr==="prof")return window.LunarisProfilePage.render({esc,ROLE,myName,profileAvatar,err});
  if(scr==="vault")return window.LunarisVaultPage.render({esc,vaultTab,vaultLoading,vaultError,vaultAssets});
  if(scr==="hist"){let h=[];try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]")}catch{}
    return`<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${h.length?`<ul class="pl">${h.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`}
  return window.LunarisRoomsPage.renderWait({e,ROST,cfg,remote,code,HOST,ME,esc});
}
function game(){return window.LunarisGamePage.render({G,ME,ROLE,RI,chat,notes,voteNote,sheet,pick,say,fresh,remote,skip,pr,nm,esc,line,pendN,wc,dc,wsave})}
function render(){
  if(G){const v0=pr();if(v0.phase!==pph){pph=v0.phase;sheet=""}const vn=JSON.stringify(voteNote||[]);if(vn!==lastVN){lastVN=vn;if(voteNote&&voteNote.length)sheet="log"}}
  if(G){const v=pr();
    if(v.phase!==lastPh){lastPh=v.phase;const f=({NIGHT:sfx.night,DAWN:sfx.dawn,VOTE:sfx.vote,REVOTE:sfx.vote})[v.phase];if(f){f();vib(60)}
      if(v.phase==="GAME_OVER"){const w=(v.me.role==="wolf")===(v.winner==="wolves");w?sfx.win():sfx.lose();if(!rec){rec=true;stat(w)}}}
    const dd=new Set(v.players.filter(p=>!p.alive).map(p=>p.id));fresh=[...dd].filter(id=>!prevDead.has(id));prevDead=dd;if(fresh.length){sfx.death();vib([200,80,200])}}
  document.body.classList.toggle("game",!!G);document.body.classList.toggle("night",!!G&&pr().phase==="NIGHT");
  const keep=document.querySelector("#f input,#wf input,#df input"),val=keep?keep.value:"",foc=document.activeElement===keep;
  app.innerHTML=(net?'<div id="net" role="alert">انقطع الاتصال… تتم إعادة المحاولة</div>':"")+(G?game():home());
  if(G&&!wl){wl=1;try{navigator.wakeLock&&navigator.wakeLock.request("screen").catch(()=>{})}catch{}}if(!G)wl=0;
  const ni=document.querySelector("#f input,#wf input,#df input");if(ni){ni.value=val;if(foc)ni.focus()}
  const m=$("#m");if(m)m.scrollTop=m.scrollHeight;
  if(reveal&&G){const v=pr();if(!ov.querySelector(".flip")){ov.hidden=false;ov.innerHTML=`<div style="width:min(440px,100%)"><button class="flip" data-a="flip" aria-label="اضغط لكشف دورك"><div class="fi"><div class="fc f">اضغط لكشف دورك<br>🌙</div><div class="fc b ${v.me.role==="wolf"?"wf":""}"><div class="big">${ROLE[v.me.role]}</div><p>${DESC[v.me.role]}</p>${v.me.role==="wolf"?`<p class="sm">زميلك: ${v.players.filter(p=>p.role==="wolf"&&p.id!==ME).map(p=>esc(p.name)).join("، ")||"لا أحد"}</p>`:""}</div></div></button><button class="btn go" data-a="rok" id="rok" hidden>ابدأ الليلة الأولى</button></div>`}}
  else if(settings){ov.hidden=false;ov.innerHTML=`<div class="card settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title"><h2 id="settings-title">الإعدادات</h2><button class="btn settings-action settings-sound" type="button" data-a="snd" aria-pressed="${mute}" aria-label="${mute?"تشغيل الصوت":"كتم الصوت"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4z"/>${mute?'<path d="m17 9 5 6m0-6-5 6"/>':'<path d="M16 9a5 5 0 0 1 0 6m2-9a9 9 0 0 1 0 12"/>'}</svg><span>${mute?"تشغيل الصوت":"كتم الصوت"}</span></button><button class="btn settings-action" type="button" data-a="settings-help"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 1 4 17.5zM4 4.5v13M8 7h8M8 11h8M8 15h6"/></svg><span>القواعد والأدوار</span></button><button class="btn settings-action settings-logout" type="button" data-a="logout">تسجيل الخروج</button><button class="link" type="button" data-a="settings-close">إغلاق</button></div>`}
  else if(help){ov.hidden=false;ov.innerHTML=`<div class="card" style="width:min(440px,100%)"><h2>الأدوار والقواعد</h2>${Object.keys(ROLE).map(r=>`<details><summary>${ROLE[r]}</summary><p class="mute">${DESC[r]}</p></details>`).join("")}<p class="mute sm">الليل: حارس ← عرّافة ← ذئاب ← ساحرة، ثم فجر ونقاش وتصويت. عند تعادل الأصوات تُعاد الجولة بين المتعادلين، فإن تعادلوا ثانية لا إعدام. يفوز القرويون بموت كل الذئاب، والذئاب بتساوي العدد.</p><button class="btn go" data-a="hclose">فهمت</button></div>`}
  else{ov.hidden=true;ov.innerHTML=""}
}
async function submitAuth(){
  const email=String($("#auth-email")?.value||"").trim().toLowerCase();
  const password=String($("#auth-password")?.value||"");
  const name=clean($("#auth-name")?.value||"");
  const confirm=String($("#auth-confirm")?.value||"");
  const signup=authMode==="signup";
  authMessage="";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){authMessage="أدخل بريداً إلكترونياً صحيحاً.";render();return}
  if(password.length<8){authMessage="كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.";render();return}
  if(signup&&!name){authMessage="اكتب اسم اللاعب الذي سيظهر داخل اللعبة.";render();return}
  if(signup&&password!==confirm){authMessage="كلمتا المرور غير متطابقتين.";render();return}
  authBusy=true;render();
  try{
    const result=signup?await window.LunarisRooms.signUp(email,password,name):await window.LunarisRooms.signIn(email,password);
    if(!result.session){
      authMessage="تم إنشاء الحساب. افتح رسالة التأكيد في بريدك الإلكتروني، ثم ارجع وسجّل الدخول.";
      authBusy=false;render();return;
    }
    const profile=await window.LunarisRooms.saveProfile(name||result.user?.user_metadata?.display_name||email.split("@")[0]);
    myName=profile?.display_name||name||email.split("@")[0];profileAvatar=profile?.avatar_url||"";
    try{localStorage.setItem("lg_name",myName)}catch{}
    err="";authMessage="";authBusy=false;scr="lobby";render();
  }catch(error){
    const message=String(error?.message||"");
    authMessage=/invalid login credentials/i.test(message)?"البريد الإلكتروني أو كلمة المرور غير صحيحة.":/user already registered|already been registered|email_exists/i.test(message)?"هذا البريد مسجّل بالفعل. انتقل إلى تسجيل الدخول.":/email not confirmed/i.test(message)?"يجب تأكيد بريدك الإلكتروني أولاً.":/password/i.test(message)&&/weak|short/i.test(message)?"كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.":"تعذّر إكمال العملية. تحقق من البيانات وحاول مجدداً.";
    authBusy=false;render();
  }
}
async function forgotAuthPassword(){
  const email=String($("#auth-email")?.value||"").trim().toLowerCase();
  if(!email){authMessage="اكتب بريدك الإلكتروني أولاً.";render();return}
  authBusy=true;authMessage="";render();
  try{await window.LunarisRooms.resetPassword(email);authMessage="إذا كان البريد مسجلاً، ستصلك رسالة لإعادة تعيين كلمة المرور."}
  catch(error){authMessage="تعذّر إرسال رسالة الاستعادة. تحقق من البريد وحاول مجدداً."}
  authBusy=false;render();
}
async function restoreAccount(){
  try{
    const account=await window.LunarisRooms.getCurrentProfile();
    if(account?.user&&!account.user.is_anonymous){
      myName=account.profile?.display_name||account.user.user_metadata?.display_name||account.user.email?.split("@")[0]||"لاعب";
      try{const saved=await window.LunarisRooms.saveProfile(myName);myName=saved?.display_name||myName;profileAvatar=saved?.avatar_url||account.profile?.avatar_url||""}catch(error){profileAvatar=account.profile?.avatar_url||"";console.warn("Profile bootstrap failed",error)}
      try{localStorage.setItem("lg_name",myName)}catch{}
      scr="lobby";
    }else if(location.hash.includes("error_description")){
      authMessage="تعذّر تأكيد البريد الإلكتروني. افتح الرابط الأحدث في رسالة التأكيد.";
    }
  }catch(error){console.warn("Account restore failed",error)}
  render();
}
async function logoutAccount(){
  try{
    if(remote){try{await window.LunarisRooms.request("leave")}catch{}}
    await window.LunarisRooms.signOut();
    G=null;ROST=[];remote=false;remoteStarted=false;HOST=true;joined=false;settings=false;help=false;
    myName="";profileAvatar="";try{localStorage.removeItem("lg_name")}catch{}
    authMode="signin";authMessage="";authBusy=false;err="";scr="login";render();
  }catch(error){err="تعذّر تسجيل الخروج. حاول مرة أخرى.";settings=true;render()}
}
document.addEventListener("click",e=>{
  const el=e.target.closest("[data-a]");if(!el)return;const a=el.dataset.a,t=el.dataset.t;if(["pick","vote","wolf","confirm","witch","abstain"].includes(a))sfx.tap();
  switch(a){
    case"auth-mode":authMode=authMode==="signin"?"signup":"signin";authMessage="";render();break;
    case"auth-forgot":forgotAuthPassword();break;
    case"rename":scr="login";err="";render();break;
    case"play":err="";scr="play";roomsLoading=false;render();refreshPlayRooms();break;
    case"refresh-rooms":refreshPlayRooms();break;
    case"rooms":initLB();break;
    case"jr":if(t)connect(t,false);break;
    case"prof":err="";scr="prof";render();break;
    case"psave":{const x=clean($("#pn").value);if(x){myName=x;try{localStorage.setItem("lg_name",x)}catch{}err="تم الحفظ"}else err="اكتب اسماً";render();break}
    case"copy":try{navigator.clipboard.writeText(code.toUpperCase());err="تم نسخ الرمز"}catch{err="الرمز: "+code.toUpperCase()}render();break;
    case"share":{const tx="انضم إلى غرفتي في Lunaris برمز "+code.toUpperCase();try{navigator.share?navigator.share({title:"Lunaris",text:tx}):navigator.clipboard.writeText(tx)}catch{}break}
    case"hist":scr="hist";render();break;
    case"vault":vaultTab="avatars";scr="vault";render();loadVaultAssets();break;
    case"vault-tab":if(t==="avatars"||t==="covers"){vaultTab=t;loadVaultAssets()}break;
    case"back":scr="lobby";err="";render();break;
    case"mk":err="";scr="create";render();break;
    case"mk2":{cfg={n:+$("#cn").value,d:+$("#cd").value,v:+$("#cv").value,pv:+$("#cp").value,rr:1,fill:+$("#cf").value,pub:+$("#cb").value};const al="abcdefghjkmnpqrstuvwxyz23456789";let c="";for(let i=0;i<4;i++)c+=al[Math.floor(Math.random()*al.length)];err="";connect(c,true);break}
    case"join":{const field=$("#join-code");const c=(field?.value||"").trim().toLowerCase();if(!/^[a-z0-9]{4}$/i.test(c)){err="الرمز من ٤ أحرف أو أرقام";render();break}err="";connect(c,false);break}
    case"solo":HOST=true;ME="me";ROST=[{id:ME,name:myName}];cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1};scr="wait";err="";render();break;
    case"exit":leave();G=null;scr="lobby";err="";render();break;
    case"go":{if(remote){if(!HOST)break;window.LunarisRooms.request("start").catch(e=>{err=e.message==="need_6_to_18_players"?"تحتاج الغرفة إلى 6 لاعبين على الأقل.":"تعذر بدء المباراة";render()});break}if(!HOST)break;const hs=ROST.map(r=>({id:r.id,name:r.name})),tot=cfg.fill?Math.max(cfg.n,hs.length):hs.length;if(tot<6||tot>18)break;
      const used=new Set(hs.map(p=>p.name)),bn=NAMES.filter(x=>!used.has(x)).sort(()=>Math.random()-.5),ps=[...hs];for(let i=0;ps.length<tot;i++)ps.push({id:"bot_"+i,name:bn[i]});
      G=createGame({players:ps,now:Date.now()+7000,rng:Math.random,settings:{discussionMs:cfg.d*1000,voteMs:cfg.v*1000,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr}});
      rs();scr="game";reveal=true;render();setTimeout(loop,500);break}
    case"sh":sheet=sheet===t?"":t;render();break;case"shx":sheet="";render();break;
    case"flip":el.classList.add("open");$("#rok").hidden=false;break;
    case"rok":reveal=false;render();loop();break;
    case"snd":mute=!mute;try{localStorage.setItem("lg_mute",mute?"1":"0")}catch{}render();break;
    case"help":help=true;render();break;case"hclose":help=false;render();break;
    case"settings":settings=true;render();break;case"settings-close":settings=false;render();break;case"settings-help":settings=false;help=true;render();break;case"logout":logoutAccount();break;
    case"again":if(remote){leave();G=null;scr="lobby";err="";render();break}G=null;scr="lobby";render();break;
    case"pick":pick=pick===t?null:t;render();break;
    case"confirm":{const k=pr().prompt.kind,ty={guard:"GUARD",seer:"SEER",hunter:"HUNTER_SHOOT"}[k];if(pick&&ty)act({type:ty,actor:ME,target:pick});break}
    case"pass":act({type:pr().prompt.kind==="guard"?"GUARD":"SEER",actor:ME,target:null});break;
    case"wolf":act({type:"WOLF_VOTE",actor:ME,target:t});break;
    case"wsave":wsave=!wsave;render();break;
    case"witch":act({type:"WITCH",actor:ME,save:wsave,poison:pick});break;
    case"vote":act({type:"VOTE",actor:ME,target:pr().myVote===t?null:t});break;
    case"abstain":act({type:"VOTE",actor:ME,target:null});break;
    case"tovote":say=null;if(remote){window.LunarisRooms.request("skip").catch(e=>{err="تعذر تقديم التصويت";render()});break}if(HOST)skip.add(ME);break;
  }
});
document.addEventListener("submit",e=>{const id=e.target.id;if(id==="auth-form"){e.preventDefault();if(!authBusy)submitAuth();return}if(id==="wf"||id==="df"){e.preventDefault();if(!remote)return;const i=e.target.querySelector("input"),x=i.value.trim();if(!x)return;window.LunarisRooms.request("chat",{text:x,channel:id==="wf"?"wolves":"dead"}).catch(()=>{});i.value="";return}
if(e.target.id!=="f")return;e.preventDefault();const i=e.target.querySelector("input"),x=i.value.trim();if(!x||!G)return;
  if(remote){window.LunarisRooms.request("chat",{text:x,channel:"public"}).catch(()=>{});i.value="";return}
  post(myName,x);if(HOST)hear(x,myName);i.value="";render()});
/* ===== Lunaris UI layer (engine untouched) ===== */
const sv=()=>{try{return JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{return{}}};
function plate(){return`<div class="plate"><span class="pav">${esc((myName||"ل").trim().slice(0,1))}</span><div><b>${esc(myName)}</b></div></div>`}
function avOf(id){return String(G.players.find(p=>p.id===id)?.name||"؟").trim().slice(0,1)}

const __render=render;let lk="";render=function(){__render();const k=G?"game":scr;document.body.dataset.scr=k;document.body.dataset.ph=G?pr().phase:"";if(k!==lk){lk=k;app.classList.remove("enter");void app.offsetWidth;app.classList.add("enter")}};

render();restoreAccount();setInterval(()=>{const e=$("#tm");if(e){const s=G&&G.deadline?Math.max(0,Math.ceil((G.deadline-Date.now())/1000)):-1;e.textContent=s>=0?s+" ث":"";e.style.background=s>=0&&s<=10?"#9a2f2f":"";e.style.color=s>=0&&s<=10?"#fff":""}},500);setInterval(()=>{if(remote&&window.LunarisRooms?.ready)window.LunarisRooms.request("heartbeat").catch(()=>{})},5000);render();
})();
