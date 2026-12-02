(()=>{
"use strict";
const { createGame, applyAction, viewFor, canGuardTarget } = window.LunarisEngine;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ROLE={wolf:"ذئب",villager:"قروي",seer:"عرّافة",witch:"ساحرة",hunter:"صياد",guard:"حارس"};
const DESC={wolf:"اخطف ضحية كل ليلة مع زميلك، واخدع القرية نهاراً. تفوز بتساوي العدد.",villager:"لا قوة لك إلا عقلك. ناقش وصوّت لإعدام الذئاب.",seer:"تكشف فريق لاعب كل ليلة: قروي أم ذئب.",witch:"جرعة إنقاذ وجرعة سم، مرة واحدة لكل منهما. تعرفين الضحية قبل الفجر.",hunter:"إذا متّ بأي طريقة تطلق رصاصة أخيرة.",guard:"تحمي لاعباً كل ليلة (حتى نفسك) من الذئاب فقط، وليس نفس الشخص ليلتين متتاليتين."};
const NAMES=["ليلى","عمر","سلمى","يوسف","نور","خالد","هدى","زياد","مريم","كريم","رنا","طارق","جود","ماجد","دانة","فارس","ريم","بدر","لينا","سامي"];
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
let ac=null;
function tone(f,d=.25,w=0,ty="sine"){if(mute)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.value=f;o.connect(g);g.connect(ac.destination);const s=ac.currentTime+w;g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(.1,s+.03);g.gain.exponentialRampToValueAtTime(.0001,s+d);o.start(s);o.stop(s+d+.05)}catch{}}
const sfx={night(){tone(196,.6);tone(147,.7,.3)},dawn(){tone(392,.4);tone(523,.6,.25)},death(){tone(130,.55,0,"sawtooth")},vote(){tone(440,.15)},win(){[523,659,784].forEach((f,i)=>tone(f,.4,i*.22))},lose(){[330,262,196].forEach((f,i)=>tone(f,.5,i*.3))},tap(){tone(660,.07)}};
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
  const e=err?`<p class="mute sm" style="color:var(--blood)">${esc(err)}</p>`:"";
  if(scr==="login"){const signup=authMode==="signup";return`<section class="auth-screen">
  <div class="auth-card">
    <header class="auth-brand" aria-label="Lunaris">
      <span class="auth-brand-mark" aria-hidden="true"></span>
      <div class="auth-wordmark">LUNARIS</div>
      <div class="auth-tagline">THE NIGHT IS WATCHING</div>
    </header>
    <div class="auth-heading"><h1>${signup?"إنشاء حساب":"تسجيل الدخول"}</h1><span>${signup?"انضم إلى ساحة اللعب":"عد إلى ساحة اللعب"}</span></div>
    <form id="auth-form" class="auth-form" novalidate>
      ${signup?`<label for="auth-name">اسم اللاعب</label><input id="auth-name" name="name" type="text" maxlength="14" autocomplete="nickname" placeholder="الاسم الذي سيظهر للاعبين" required>`: ""}
      <label for="auth-email">البريد الإلكتروني</label>
      <input id="auth-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" dir="ltr" required>
      <label for="auth-password">كلمة المرور</label>
      <input id="auth-password" name="password" type="password" minlength="8" autocomplete="${signup?"new-password":"current-password"}" placeholder="8 أحرف على الأقل" dir="ltr" required>
      ${signup?`<label for="auth-confirm">تأكيد كلمة المرور</label><input id="auth-confirm" name="confirm" type="password" minlength="8" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" dir="ltr" required>`: `<button class="auth-forgot" type="button" data-a="auth-forgot">نسيت كلمة المرور؟</button>`}
      <button class="btn go auth-submit" type="submit" ${authBusy?"disabled":""}>${authBusy?"جارٍ التحقق…":signup?"إنشاء الحساب":"دخول"}<span aria-hidden="true">←</span></button>
      <p class="auth-feedback" role="status" aria-live="polite">${esc(authMessage)}</p>
    </form>
    <div class="auth-switch"><button type="button" data-a="auth-mode">${signup?"تسجيل الدخول":"إنشاء حساب"}</button></div>
  </div>
</section>`}
  if(scr==="lobby"){const st=sv(),lv=Math.floor((st.p||0)/3)+1,xp=((st.p||0)%3)/3*100;return`<section class="hero lob">
<header class="lobby-top">
  <button class="hud" type="button" data-a="prof" aria-label="فتح الملف الشخصي"><span class="pav">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="" loading="lazy">`:esc((myName||"ل").trim().slice(0,1))}</span><span class="hn"><b>${esc(myName)}</b><small style="--xp:${xp}%">المستوى ${lv}</small></span></button>
  <button class="lobby-settings" type="button" data-a="settings" aria-label="الإعدادات" title="الإعدادات"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/></svg></button>
</header>
<div class="lobby-feedback">${e}</div>
<nav class="dock" aria-label="التنقل الرئيسي">
  <button class="btn go play lobby-play" type="button" data-a="play">العب الآن</button>
  <button type="button" data-a="vault"><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 8.5 4.5 5h15L21 8.5v11H3zM3 9h18M8 5l1 4m7-4-1 4M10 13h4v3h-4zM3 12h2m14 0h2"/></svg></i><span>الخزنة</span></button>
  <button type="button" data-a="solo"><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 4 6 3 2-2 2 2 6-3-1 9-4 7h-6l-4-7zM8.5 12h.01M15.5 12h.01M9 16q3 2 6 0"/></svg></i><span>تدرّب</span></button>
</nav></section>`}
  if(scr==="play")return`<section class="hero"><div><h1>ابدأ اللعب</h1></div><div class="card play-options">${e}<button class="btn go" data-a="mk">فتح غرفة</button><div class="play-divider"><span>أو</span></div><label for="join-code">رمز الغرفة</label><div class="row"><input id="join-code" type="text" maxlength="4" minlength="4" inputmode="text" autocomplete="off" placeholder="أدخل الرمز" dir="ltr" style="text-align:center;letter-spacing:5px;text-transform:uppercase"><button class="btn" data-a="join" style="width:auto;margin:0">انضمام</button></div><div class="public-rooms">${playRoomsMarkup()}</div><button class="link" data-a="back">رجوع</button></div></section>`;
  if(scr==="rooms")return`<section class="hero"><div><h1>اختيار غرفة</h1></div><div class="card">${e}${rooms.length?`<ul class="pl">${rooms.map(r=>{const c=String(r.c||"").replace(/[^a-z0-9]/gi,"").slice(0,4),f=(+r.n)>=(+r.cap);return`<li><b>${esc(String(r.h||"").slice(0,14))} · ${Number(r.n)||0}/${Number(r.cap)||0}</b>${f?'<span class="tag">ممتلئة</span>':`<button class="btn" style="width:auto;margin:0;min-height:44px" data-a="jr" data-t="${c}">انضم</button>`}</li>`}).join("")}</ul>`:'<p class="mute">لا توجد غرف عامة الآن. أنشئ غرفتك أو انضم برمز.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`;
  if(scr==="prof"){let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
    const p=s.p||0,w=s.w||0;
    return`<section class="hero"><div class="profile-heading">${profileAvatar?`<img class="profile-avatar" src="${esc(profileAvatar)}" alt="الصورة الشخصية">`:""}<h1>${esc(myName)}</h1></div><div class="card">${e}<label for="pn">الاسم</label><input id="pn" maxlength="14" value="${esc(myName)}" autocomplete="off"><button class="btn go" data-a="psave">حفظ</button>
<h3 style="margin-top:14px">إحصائياتك (على هذا الجهاز)</h3><ul class="pl"><li><b>المباريات</b><span class="tag">${p}</span></li><li><b>الانتصارات</b><span class="tag g">${w}</span></li><li><b>نسبة الفوز</b><span class="tag">${p?Math.round(w*100/p)+"٪":"—"}</span></li></ul>
<h3 style="margin-top:12px">آخر المباريات</h3>${h.length?`<ul class="pl">${h.slice(0,8).map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute sm">لا مباريات بعد.</p>'}<button class="btn" type="button" data-a="hist">سجل المباريات الكامل</button><button class="link" data-a="back">رجوع</button></div></section>`}
  if(scr==="vault"){const isAvatar=vaultTab==="avatars";const label=isAvatar?"الافتارات":"الأغلفة";const content=vaultLoading?`<div class="vault-state" role="status">جارٍ تحميل ${label}…</div>`:vaultError?`<div class="vault-state vault-error" role="alert">${esc(vaultError)}</div>`:vaultAssets.length?`<div class="vault-assets" role="tabpanel" aria-label="${label}">${vaultAssets.map(item=>`<article class="vault-asset"><img src="${esc(item.imageUrl)}" alt="${esc(item.title||item.asset_key)}" loading="lazy"><strong>${esc(item.title||item.asset_key)}</strong></article>`).join("")}</div>`:`<section class="vault-empty" role="tabpanel" aria-label="${label}">
        <div class="vault-empty-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5h16v13H4zM4 15l4-4 3 3 3-4 6 6M8 9h.01"/></svg></div>
        <h2>${isAvatar?"لا توجد افتارات متاحة حالياً":"لا توجد أغلفة متاحة حالياً"}</h2>
        <p>${isAvatar?"ستظهر هنا صور الافتارات التي يمكن للاعب اختيارها.":"ستظهر هنا صور الأغلفة التي يمكن للاعب اختيارها."}</p>
      </section>`;return`<section class="hero vault-screen">
    <div class="vault-heading"><h1>الخزنة</h1></div>
    <div class="card vault-card">
      <div class="vault-tabs" role="tablist" aria-label="محتويات الخزنة">
        <button type="button" role="tab" data-a="vault-tab" data-t="avatars" aria-selected="${isAvatar}">الافتارات</button>
        <button type="button" role="tab" data-a="vault-tab" data-t="covers" aria-selected="${!isAvatar}">الأغلفة</button>
      </div>
      ${content}
      <button class="link vault-back" type="button" data-a="back">رجوع</button>
    </div>
  </section>`}
  if(scr==="hist"){let h=[];try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]")}catch{}
    return`<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${h.length?`<ul class="pl">${h.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`}
  if(scr==="create"){const o=(arr,cur,f)=>arr.map(x=>`<option value="${x}"${x==cur?" selected":""}>${f?f(x):x}</option>`).join("");
    return`<section class="hero"><div class="card">${e}
<label for="cn">عدد اللاعبين (٦ إلى ١٨)</label><select id="cn">${o([6,7,8,9,10,11,12,13,14,15,16,17,18],cfg.n)}</select>
<label for="cd">مدة النقاش</label><select id="cd">${o([60,120,180],cfg.d,x=>x+" ثانية")}</select>
<label for="cv">مدة التصويت</label><select id="cv">${o([30,45,60],cfg.v,x=>x+" ثانية")}</select>
<label for="cp">نوع التصويت</label><select id="cp">${o([0,1],cfg.pv,x=>x?"علني":"سري")}</select>
<label for="cf">إكمال النقص بالبوتات</label><select id="cf">${o([1,0],cfg.fill,x=>x?"نعم":"لا، لاعبون حقيقيون فقط")}</select>
<label for="cb">ظهور الغرفة</label><select id="cb">${o([0,1],cfg.pub,x=>x?"عامة (تظهر في اختيار غرفة)":"خاصة (بالرمز فقط)")}</select>
<button class="btn go" data-a="mk2">إنشاء الغرفة</button><button class="link" data-a="back">رجوع</button></div></section>`}
  const n=ROST.length,tot=cfg.fill?Math.max(cfg.n,n):n,okk=tot>=6&&tot<=18;
  return`<section class="hero"><div><h1>غرفة الانتظار</h1>${remote?`<p>رمز الغرفة: <b style="letter-spacing:4px;direction:ltr;display:inline-block">${esc(code.toUpperCase())}</b></p>`:"<p>تدرّب ضد البوتات</p>"}</div>
<div class="card">${e}<h3>اللاعبون (${n})</h3><ul class="pl">${ROST.map((r,i)=>`<li><b>${esc(r.name)}</b><span class="tag ${i?"":"g"}">${i?(r.id===ME?"أنت · جاهز":"🟢 متصل · جاهز"):"👑 المضيف"}</span></li>`).join("")}</ul>
<p class="mute sm">النقاش ${cfg.d} ث · التصويت ${cfg.v} ث · ${cfg.pv?"علني":"سري"} · ${cfg.rr?"تُكشف هوية الخارج":"هوية الخارج مخفية"}${cfg.fill?" · يكمّل البوتات حتى "+tot:""}</p>
${HOST?`<button class="btn go" data-a="go" ${okk?"":"disabled"}>ابدأ المباراة</button>${okk?"":'<p class="mute sm">يلزم ٦ لاعبين على الأقل (أو فعّل البوتات).</p>'}`:'<p class="mute">بانتظار المضيف ليبدأ المباراة…</p>'}${remote?'<div class="row"><button class="btn" data-a="copy">نسخ الرمز</button><button class="btn" data-a="share">مشاركة</button></div>':""}<button class="link" data-a="exit">خروج</button></div></section>`}
function nightH(v){const p=v.prompt;
  if(!p||p.kind==="sleep")return`<div class="card sleep"><div class="moon">🌙</div><h2>القرية نائمة…</h2><p class="mute">أغمض عينيك ولا تُصدر صوتاً.</p></div>`;
  if(p.done)return`<div class="card sleep"><div class="moon">✨</div><h2>تم اختيارك</h2></div>`;
  if(p.kind==="guard")return`<div class="card"><h2>من تحميه الليلة؟</h2><p class="mute sm">اضغط على جذع من تحميه. يمكنك حماية نفسك، لكن ليس من حميتَه البارحة.</p>${ok("تأكيد الحماية")}<button class="btn" data-a="pass">لا أحمي أحداً</button></div>`;
  if(p.kind==="seer")return`<div class="card"><h2>من تريد كشف فريقه؟</h2><p class="mute sm">اضغط على جذع اللاعب.</p>${ok("اكشف")}<button class="btn" data-a="pass">تمرير</button></div>`;
  if(p.kind==="wolves")return`<div class="card"><h2>اختر ضحية الذئاب</h2><p class="mute sm">اضغط على جذع الضحية، وزميلك الذئب سيوافقك. ${v.players.filter(x=>x.role==="wolf"&&x.id!==ME).map(x=>"زميلك: "+esc(x.name)).join("، ")}</p></div>${wchatH()}`;
  if(p.kind==="witch")return`<div class="card"><h2>قرار الساحرة</h2><p>${p.victim?`ضحية الذئاب الليلة: <b>${nm(p.victim)}</b>`:"لم يختر الذئاب ضحية."}</p>
    ${p.canSave?`<button class="btn" data-a="wsave" style="${wsave?"border-color:var(--ok)":""}">${wsave?"✔ سأنقذها":"استعمل جرعة الإنقاذ"}</button>`:'<p class="mute sm">جرعة الإنقاذ غير متاحة.</p>'}
    ${p.canPoison?`<h3 style="margin-top:12px">جرعة السم (اختياري)</h3><p class="mute sm">اضغط على جذع من تريد تسميمه.</p>`:'<p class="mute sm">جرعة السم مستعملة.</p>'}<button class="btn go" data-a="witch">${wsave||pick?"تأكيد":"لا أفعل شيئاً"}</button></div>`;
  return""}
function dawnH(v){const i=v.log.map(e=>e.kind).lastIndexOf("dawn"),ls=i<0?[]:v.log.slice(i).filter(e=>["dawn","death","hunter_skipped"].includes(e.kind));
  return`<div class="card dawn"><div class="moon">🌅</div>${ls.map(e=>`<p><b>${line(v,e)}</b></p>`).join("")}</div>`}
function chatH(talk){return`<div class="card"><h3>نقاش القرية</h3><div class="msgs" id="m">${chat.map(m=>`<div><b>${esc(m.n)}:</b> ${esc(m.t)}</div>`).join("")||'<span class="mute sm">لا كلام بعد.</span>'}</div>
${talk?`<form class="row" id="f" style="margin-top:8px"><input type="text" maxlength="120" placeholder="اتهم أو دافع…" aria-label="رسالتك"><button class="btn">إرسال</button></form>`:""}</div>`}
const cbox=(arr,id,ph)=>`<div class="msgs">${arr.map(m=>`<div><b>${esc(m.n)}:</b> ${esc(m.t)}</div>`).join("")||'<span class="mute sm">لا رسائل بعد.</span>'}</div><form class="row" id="${id}" style="margin-top:8px"><input type="text" maxlength="120" placeholder="${ph}" aria-label="${ph}"><button class="btn">إرسال</button></form>`;
const wchatH=v=>(remote&&v?.me?.role==="wolf"&&v.me.alive)?`<div class="card"><h3>همس الذئاب 🐺</h3>${cbox(wc,"wf","تشاوروا سراً…")}</div>`:"";
const dchatH=v=>remote&&!v.me.alive&&v.phase!=="GAME_OVER"?`<div class="card"><h3>دردشة الأموات</h3><p class="mute sm">لا يراها الأحياء.</p>${cbox(dc,"df","اكتب للأموات…")}</div>`:"";
const fire='<div class="fire" aria-hidden="true"><i class="glow"></i><i class="lg a"></i><i class="lg b"></i><i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i></div>';
function seatMode(v){const p=v.prompt;if(!p)return null;
  if(v.phase==="NIGHT"){if(p.done)return null;
    if(p.kind==="guard"||p.kind==="seer")return{a:"pick",targets:p.targets,sel:pick};
    if(p.kind==="wolves"&&!(remote?p.myVote:G.wolfVotes[ME]))return{a:"wolf",targets:p.targets,sel:null};
    if(p.kind==="witch"&&p.canPoison)return{a:"pick",targets:p.poisonTargets,sel:pick};return null}
  if(p.kind==="vote")return{a:"vote",targets:p.targets,sel:v.myVote};
  if(p.kind==="hunter")return{a:"pick",targets:p.targets,sel:pick};return null}
function hintOf(v){const p=v.prompt,ph=v.phase,me=v.me,N=remote?0:pendN(),w=n=>n>0?` · بانتظار ${n}`:"";
  if(ph==="GAME_OVER")return"انتهت المباراة";
  if(!me.alive&&ph!=="HUNTER_SHOT")return"خرجتَ من اللعبة… تابع بصمت";
  if(pick&&p&&!p.done&&["NIGHT","HUNTER_SHOT"].includes(ph))return"اخترتَ "+nm(pick)+" · اضغط تأكيد";
  if(ph==="NIGHT"){if(!p||p.kind==="sleep")return"القرية نائمة… أغمض عينيك";if(p.done||(p.kind==="wolves"&&(remote?p.myVote:G.wolfVotes[ME])))return"تم اختيارك"+w(N);return{guard:"اختر من تحميه الليلة",seer:"اختر من تكشف فريقه",wolves:"اختر ضحية الذئاب",witch:"قرار الساحرة"}[p.kind]||""}
  if(ph==="DAWN")return"طلع الفجر…";
  if(ph==="DISCUSSION")return"ناقش واتهم ودافع، ثم صوّتوا";
  if(ph==="VOTE"||ph==="REVOTE")return p&&p.kind==="vote"&&!p.done&&!v.myVote?"صوّت لمن تشك فيه":v.myVote?"صوّتَّ ضد "+nm(v.myVote)+" · اضغط عليه للتراجع"+w(N):"تم تصويتك"+w(N);
  if(ph==="HUNTER_SHOT")return p&&p.kind==="hunter"?"أطلق رصاصتك الأخيرة":"الصياد يختار هدفه…";return""}
function game(){const v=pr(),me=v.me,ph=v.phase;let b="";
  if(ph==="GAME_OVER")b=`<div class="card dawn"><div class="moon">${v.winner==="village"?"🏆":"🐺"}</div><h1>فاز ${v.winner==="wolves"?"الذئاب":"القرويون"}!</h1><p style="font-weight:800;color:var(--ember-hi)">${(v.me.role==="wolf")===(v.winner==="wolves")?"فزتَ 🎉":"خسرتَ هذه الجولة"} · دورك: ${ROLE[v.me.role]}</p><ul class="pl" style="margin-top:10px">${v.players.map(p=>`<li><b>${esc(p.name)}</b><span class="tag ${p.role==="wolf"?"w":""}">${ROLE[p.role]}</span></li>`).join("")}</ul><details open style="margin-top:10px"><summary>كيف سارت الليالي</summary><ul class="log">${v.log.map(e=>line(v,e)).filter(Boolean).map(l=>`<li>${l}</li>`).join("")}</ul></details><button class="btn go" data-a="again">العب مجدداً</button></div>`;
  else if(ph==="NIGHT")b=nightH(v);else if(ph==="DAWN")b=dawnH(v);
  else if(ph==="DISCUSSION")b=``+chatH(v.me.alive)+`<button class="btn go" data-a="tovote" ${remote&&skip.has(ME)?"disabled":""}>${remote&&skip.has(ME)?"تم تسجيل طلبك":"ابدأ التصويت"}</button>`;
  else if(ph==="VOTE"||ph==="REVOTE"){const p=v.prompt;b=p&&p.kind==="vote"?`<div class="card"><h2>${ph==="REVOTE"?"إعادة التصويت بين المتعادلين":"صوّت لمن تشك فيه"}</h2><p class="mute sm">اضغط على جذع من تشك فيه، ومرة ثانية للتراجع.</p><button class="btn" data-a="abstain">امتناع</button></div>`:`<div class="card"><h2>القرية تصوّت…</h2></div>`}
  else if(ph==="HUNTER_SHOT"){const p=v.prompt;b=p&&p.kind==="hunter"?`<div class="card"><h2>أطلق رصاصتك الأخيرة</h2><p class="mute sm">اضغط على جذع هدفك.</p>${ok("أطلق")}</div>`:`<div class="card sleep"><h2>الصياد يختار هدفه الأخير…</h2></div>`}
  const sc=v.seerChecks&&v.seerChecks.length?`<div class="card"><h3>ما كشفتَه</h3><ul class="log">${v.seerChecks.map(c=>`<li>الليلة ${c.night}: ${nm(c.target)} ← ${c.team==="wolves"?"ذئب":"قروي"}</li>`).join("")}</ul></div>`:"";
  const ls=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(n=>"تصويت: "+n)];
  const hint=hintOf(v),tabs=`<button class="tb" data-a="sh" data-t="log">📜 السجل${voteNote&&voteNote.length?" •":""}</button>`+(ph!=="DISCUSSION"&&chat.length?`<button class="tb" data-a="sh" data-t="chat">💬 النقاش</button>`:"")+(sc?`<button class="tb" data-a="sh" data-t="seer">✧ كشفتَه</button>`:"")+`<button class="tb" data-a="help">؟ القواعد</button>`;
  const vnH=voteNote&&voteNote.length?`<div class="card"><h3>نتيجة التصويت</h3><ul class="log">${voteNote.map(r=>`<li>${r}</li>`).join("")}</ul></div>`:"";
  const body=sheet==="chat"?chatH(false):sheet==="seer"?sc:vnH+`<div class="card"><h3>سجل الأحداث (${ls.length})</h3><ul class="log">${ls.map(l=>`<li>${l}</li>`).join("")||'<li class="mute">لا أحداث بعد.</li>'}</ul></div>`;
  const shH=sheet?`<div class="bk" data-a="shx"></div><div class="sheet"><button class="link" data-a="shx" style="width:100%">إغلاق ✕</button>${body}</div>`:"";
  return`<div class="gs"><div class="card" style="flex:none"><div class="bar"><strong>${{NIGHT:"الليلة "+v.night+" 🌙",DAWN:"الفجر 🌅",DISCUSSION:"النهار "+v.night+" ☀️",VOTE:"التصويت",REVOTE:"إعادة التصويت",HUNTER_SHOT:"رصاصة الصياد",GAME_OVER:"انتهت اللعبة"}[ph]}</strong><span id="tm" class="tag"></span><span class="tag ${me.role==="wolf"?"w":"g"}">${ROLE[me.role]}${me.alive?"":" · ميت"}</span></div></div><div class="hint">${hint}</div>${ph==="GAME_OVER"?"":`<div class="mid">${ring(v)}</div>`}<div class="act${ph==="GAME_OVER"?" full":""}">${b}${wchatH(v)}${dchatH(v)}</div><div class="tabs">${tabs}</div></div>${shH}`}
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
const RI={wolf:"🐺",villager:"🧑‍🌾",seer:"🔮",witch:"🧪",hunter:"🏹",guard:"🛡"};
function ring(v){const n=v.players.length,mode=seatMode(v),mi=v.players.findIndex(p=>p.id===ME),R=37,sp=2*Math.PI*R/n,d=Math.min(16,sp*.8),nw=Math.min(26,sp*1.1),fs=n>12?.56:n>9?.64:.74;
  const vc={};if(v.votes)for(const t of Object.values(v.votes))vc[t]=(vc[t]||0)+1;
  const fx='<i class="fog"></i><i class="stones"></i>'+[-30,-12,8,26,40,-20].map((x,i)=>`<i class="sk" style="--x:${x}px;--dl:${(i*.45).toFixed(2)}s"></i>`).join("")+[-14,0,12].map((x,i)=>`<i class="sm" style="--x:${x}px;--dl:${i*1.6}s"></i>`).join("");
  const seats=v.players.map((p,i)=>{const a=(90+((i-mi+n)%n)*360/n)*Math.PI/180,x=50+R*Math.cos(a),y=50+R*Math.sin(a),can=!!mode&&mode.targets.includes(p.id);
    return`<div class="seat${p.alive?"":" d"}${p.id===ME?" me":""}${say===p.id?" say":""}${fresh.includes(p.id)?" fresh":""}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${d.toFixed(1)}%;--d:${d.toFixed(1)};--nw:${nw.toFixed(1)};--fs:${fs}rem"><button class="stump${can?" can":""}" ${can?`data-a="${mode.a}" data-t="${p.id}"`:'disabled tabindex="-1"'} aria-pressed="${!!mode&&mode.sel===p.id}" aria-label="${esc(p.name)}${p.alive?"":" (ميت)"}"><span class="pp">${p.alive?avOf(p.id):"💀"}</span></button><span class="nm">${esc(p.name)}</span>${p.role?`<span class="rt${p.role==="wolf"?" w":""}" title="${ROLE[p.role]}">${RI[p.role]}</span>`:""}${vc[p.id]?`<span class="vc">${vc[p.id]}</span>`:""}</div>`}).join("");
  return`<div class="ring" role="group" aria-label="حلقة القرية حول النار">${fx}${fire}${seats}</div>`}
const __game=game;game=function(){let h=__game();if(G&&pr().phase==="GAME_OVER"){const v=pr(),ls=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(x=>"تصويت: "+x)];h=h.replace('<div class="act full">','<div class="act full"><details class="card"><summary>📜 ملخص الليالي والتصويت</summary><ul class="log" style="max-height:30dvh">'+ls.map(l=>`<li>${l}</li>`).join("")+'</ul></details>')}return h};
const __render=render;let lk="";render=function(){__render();const k=G?"game":scr;document.body.dataset.scr=k;document.body.dataset.ph=G?pr().phase:"";if(k!==lk){lk=k;app.classList.remove("enter");void app.offsetWidth;app.classList.add("enter")}};

render();restoreAccount();setInterval(()=>{const e=$("#tm");if(e){const s=G&&G.deadline?Math.max(0,Math.ceil((G.deadline-Date.now())/1000)):-1;e.textContent=s>=0?s+" ث":"";e.style.background=s>=0&&s<=10?"#9a2f2f":"";e.style.color=s>=0&&s<=10?"#fff":""}},500);setInterval(()=>{if(remote&&window.LunarisRooms?.ready)window.LunarisRooms.request("heartbeat").catch(()=>{})},5000);render();
})();
