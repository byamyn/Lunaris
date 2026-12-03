(()=>{
"use strict";
function render(ctx){
  const {G,ME,ROLE,RI,chat,notes,voteNote,sheet,pick,say,fresh,remote,skip,pr,nm,esc,pendN,wc,dc,wsave}=ctx;
  const Chat=window.LunarisGameChat;
  const line=(v,e)=>{switch(e.kind){
  case"dawn":return e.peaceful?"طلع الفجر وعاشت القرية ليلة هادئة.":"طلع الفجر على خبر مؤلم…";
  case"death":return`${nm(e.id)} (${ROLE[e.role]}) ${{night:"قُتل في الليل",execution:"أُعدم بقرار القرية",hunter:"سقط برصاصة الصياد",left:"انسحب"}[e.reason]}.`;
  case"revote":return`تعادلت الأصوات: إعادة التصويت بين ${e.candidates.map(nm).join(" و")}.`;
  case"no_execution":return"لا إعدام اليوم.";case"hunter_skipped":return"الصياد لم يطلق رصاصته.";
  case"game_over":return`انتهت اللعبة: فاز ${e.winner==="wolves"?"الذئاب":"القرويون"}.`;default:return""}};
  const ok=(label,extra="")=>`<button class="btn go" data-a="confirm" ${pick?"":"disabled"} ${extra}>${label}</button>`;
  const fire='<div class="fire" aria-hidden="true"><i class="glow"></i><i class="lg a"></i><i class="lg b"></i><i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i></div>';
  function nightH(v){
    const p=v.prompt;
    if(!p||p.kind==="sleep")return`<div class="card sleep"><div class="moon" aria-hidden="true">L</div><h2>القرية نائمة…</h2><p class="mute">أغمض عينيك ولا تُصدر صوتاً.</p></div>`;
    if(p.done)return`<div class="card sleep"><div class="moon" aria-hidden="true">L</div><h2>تم اختيارك</h2></div>`;
    if(p.kind==="guard")return`<div class="card"><h2>من تحميه الليلة؟</h2><p class="mute sm">اضغط على جذع من تحميه. يمكنك حماية نفسك، لكن ليس من حميتَه البارحة.</p>${ok("تأكيد الحماية")}<button class="btn" data-a="pass">لا أحمي أحداً</button></div>`;
    if(p.kind==="seer")return`<div class="card"><h2>من تريد كشف فريقه؟</h2><p class="mute sm">اضغط على جذع اللاعب.</p>${ok("اكشف")}<button class="btn" data-a="pass">تمرير</button></div>`;
    if(p.kind==="wolves")return`<div class="card"><h2>اختر ضحية الذئاب</h2><p class="mute sm">اضغط على جذع الضحية، وزميلك الذئب سيوافقك. ${v.players.filter(x=>x.role==="wolf"&&x.id!==ME).map(x=>"زميلك: "+esc(x.name)).join("، ")}</p></div>`;
    if(p.kind==="witch")return`<div class="card"><h2>قرار الساحرة</h2><p>${p.victim?`ضحية الذئاب الليلة: <b>${nm(p.victim)}</b>`:"لم يختر الذئاب ضحية."}</p>
      ${p.canSave?`<button class="btn" data-a="wsave" style="${ctx.wsave?"border-color:var(--ok)":""}">${ctx.wsave?"سأنقذها":"استعمل جرعة الإنقاذ"}</button>`:'<p class="mute sm">جرعة الإنقاذ غير متاحة.</p>'}
      ${p.canPoison?`<h3 style="margin-top:12px">جرعة السم (اختياري)</h3><p class="mute sm">اضغط على جذع من تريد تسميمه.</p>`:'<p class="mute sm">جرعة السم مستعملة.</p>'}<button class="btn go" data-a="witch">${ctx.wsave||pick?"تأكيد":"لا أفعل شيئاً"}</button></div>`;
    return"";
  }
  function dawnH(v){
    const i=v.log.map(e=>e.kind).lastIndexOf("dawn"),ls=i<0?[]:v.log.slice(i).filter(e=>["dawn","death","hunter_skipped"].includes(e.kind));
    return`<div class="card dawn"><div class="moon dawn-mark" aria-hidden="true">✦</div>${ls.map(e=>`<p><b>${line(v,e)}</b></p>`).join("")}</div>`;
  }
  function seatMode(v){
    const p=v.prompt;if(!p)return null;
    if(v.phase==="NIGHT"){
      if(p.done)return null;
      if(p.kind==="guard"||p.kind==="seer")return{a:"pick",targets:p.targets,sel:pick};
      if(p.kind==="wolves"&&!(remote?p.myVote:G.wolfVotes[ME]))return{a:"wolf",targets:p.targets,sel:null};
      if(p.kind==="witch"&&p.canPoison)return{a:"pick",targets:p.poisonTargets,sel:pick};
      return null;
    }
    if(p.kind==="vote")return{a:"vote",targets:p.targets,sel:v.myVote};
    if(p.kind==="hunter")return{a:"pick",targets:p.targets,sel:pick};
    return null;
  }
  function hintOf(v){
    const p=v.prompt,ph=v.phase,me=v.me,N=remote?0:pendN(),w=n=>n>0?` · بانتظار ${n}`:"";
    if(ph==="GAME_OVER")return"انتهت المباراة";
    if(!me.alive&&ph!=="HUNTER_SHOT")return"خرجتَ من اللعبة… تابع بصمت";
    if(pick&&p&&!p.done&&["NIGHT","HUNTER_SHOT"].includes(ph))return"اخترتَ "+nm(pick)+" · اضغط تأكيد";
    if(ph==="NIGHT"){
      if(!p||p.kind==="sleep")return"القرية نائمة… أغمض عينيك";
      if(p.done||(p.kind==="wolves"&&(remote?p.myVote:G.wolfVotes[ME])))return"تم اختيارك"+w(N);
      return{guard:"اختر من تحميه الليلة",seer:"اختر من تكشف فريقه",wolves:"اختر ضحية الذئاب",witch:"قرار الساحرة"}[p.kind]||"";
    }
    if(ph==="DAWN")return"طلع الفجر…";
    if(ph==="DISCUSSION")return"ناقش واتهم ودافع، ثم صوّتوا";
    if(ph==="VOTE"||ph==="REVOTE")return p&&p.kind==="vote"&&!p.done&&!v.myVote?"صوّت لمن تشك فيه":v.myVote?"صوّتَّ ضد "+nm(v.myVote)+" · اضغط عليه للتراجع"+w(N):"تم تصويتك"+w(N);
    if(ph==="HUNTER_SHOT")return p&&p.kind==="hunter"?"أطلق رصاصتك الأخيرة":"الصياد يختار هدفه…";
    return"";
  }
  function ring(v){
    const n=v.players.length,mode=seatMode(v),mi=v.players.findIndex(p=>p.id===ME),R=37,sp=2*Math.PI*R/n,d=Math.min(16,sp*.8),nw=Math.min(26,sp*1.1),fs=n>12?.56:n>9?.64:.74;
    const vc={};if(v.votes)for(const t of Object.values(v.votes))vc[t]=(vc[t]||0)+1;
    const fx='<i class="fog"></i><i class="stones"></i>'+[-30,-12,8,26,40,-20].map((x,i)=>`<i class="sk" style="--x:${x}px;--dl:${(i*.45).toFixed(2)}s"></i>`).join("")+[-14,0,12].map((x,i)=>`<i class="sm" style="--x:${x}px;--dl:${i*1.6}s"></i>`).join("");
    const seats=v.players.map((p,i)=>{
      const a=(90+((i-mi+n)%n)*360/n)*Math.PI/180,x=50+R*Math.cos(a),y=50+R*Math.sin(a),can=!!mode&&mode.targets.includes(p.id);
      return`<div class="seat${p.alive?"":" d"}${p.id===ME?" me":""}${say===p.id?" say":""}${fresh.includes(p.id)?" fresh":""}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${d.toFixed(1)}%;--d:${d.toFixed(1)};--nw:${nw.toFixed(1)};--fs:${fs}rem"><button class="stump${can?" can":""}" ${can?`data-a="${mode.a}" data-t="${p.id}"`:'disabled tabindex="-1"'} aria-pressed="${!!mode&&mode.sel===p.id}" aria-label="${esc(p.name)}${p.alive?"":" (ميت)"}"><span class="pp">${p.alive?String(p.name||"؟").trim().slice(0,1):"×"}</span></button><span class="nm">${esc(p.name)}</span>${p.role?`<span class="rt${p.role==="wolf"?" w":""}" title="${ROLE[p.role]}">${ROLE[p.role]}</span>`:""}${vc[p.id]?`<span class="vc">${vc[p.id]}</span>`:""}</div>`;
    }).join("");
    return`<div class="ring" role="group" aria-label="حلقة القرية حول النار">${fx}${fire}${seats}</div>`;
  }
  function game(){
    const v=pr(),me=v.me,ph=v.phase;let b="";
    if(ph==="GAME_OVER"){const won=(v.me.role==="wolf")===(v.winner==="wolves"),wolves=v.players.filter(p=>p.role==="wolf"),others=v.players.filter(p=>p.role!=="wolf");b=`<div class="card result-screen"><div class="result-overline">LUNARIS · MATCH REPORT</div><div class="result-emblem ${v.winner==="wolves"?"wolves":"village"}">${v.winner==="wolves"?"W":"V"}</div><span class="result-outcome">${v.winner==="wolves"?"انتصار الذئاب":"انتصار القرية"}</span><h1>${won?"لقد فزت بالمباراة":"انتهت المباراة بخسارتك"}</h1><p class="result-role-line">دورك: <b>${ROLE[v.me.role]}</b></p><div class="result-divider"></div><div class="result-roster-head"><h2>كشف الأدوار</h2><span>${v.players.length} لاعبين</span></div><div class="result-team"><div class="result-team-title"><b>الذئاب</b><span>${wolves.length}</span></div><ul class="result-player-list">${wolves.map(p=>`<li><span>${esc(p.name)}</span><b>${ROLE[p.role]}</b></li>`).join("")||"<li>لا يوجد</li>"}</ul></div><div class="result-team village-team"><div class="result-team-title"><b>أهل القرية</b><span>${others.length}</span></div><ul class="result-player-list">${others.map(p=>`<li><span>${esc(p.name)}</span><b>${ROLE[p.role]}</b></li>`).join("")||"<li>لا يوجد</li>"}</ul></div><button class="btn go result-again" data-a="again">العب مجدداً</button></div>`;}
    else if(ph==="NIGHT")b=nightH(v);else if(ph==="DAWN")b=dawnH(v);
    else if(ph==="DISCUSSION")b=Chat.renderChat(v.me.alive,chat,esc)+`<button class="btn go" data-a="tovote" ${remote&&skip.has(ME)?"disabled":""}>${remote&&skip.has(ME)?"تم تسجيل طلبك":"ابدأ التصويت"}</button>`;
    else if(ph==="VOTE"||ph==="REVOTE"){const p=v.prompt,selected=v.myVote?nm(v.myVote):"";b=p&&p.kind==="vote"?`<div class="card vote-stage"><div class="vote-stage-head"><span class="vote-stage-index">BALLOT · ${ph==="REVOTE"?"02":"01"}</span><span class="vote-stage-state">${v.myVote?"تم تسجيل صوتك":"بانتظار اختيارك"}</span></div><h2>${ph==="REVOTE"?"جولة إعادة التصويت":"من تشتبه به؟"}</h2><p class="mute sm">${v.myVote?"صوتك الحالي لصالح "+selected+". اضغط على اللاعب نفسه لسحب صوتك أو اختر لاعباً آخر.":"اختر لاعباً من ساحة القرية لتسجيل صوتك."}</p><div class="vote-selection ${v.myVote?"has-selection":""}"><small>اختيارك الحالي</small><b>${selected||"لم تختر بعد"}</b></div><button class="btn vote-abstain" data-a="abstain">${v.myVote?"إلغاء صوتي":"امتناع عن التصويت"}</button></div>`:`<div class="card vote-stage vote-waiting"><span class="vote-stage-index">BALLOT</span><h2>التصويت جارٍ</h2><p class="mute sm">بانتظار بقية اللاعبين لتسجيل أصواتهم…</p></div>`;}
    else if(ph==="HUNTER_SHOT"){const p=v.prompt;b=p&&p.kind==="hunter"?`<div class="card"><h2>أطلق رصاصتك الأخيرة</h2><p class="mute sm">اضغط على جذع هدفك.</p>${ok("أطلق")}</div>`:`<div class="card sleep"><h2>الصياد يختار هدفه الأخير…</h2></div>`;}
    const sc=v.seerChecks&&v.seerChecks.length?`<div class="card"><h3>ما كشفتَه</h3><ul class="log">${v.seerChecks.map(c=>`<li>الليلة ${c.night}: ${nm(c.target)} ← ${c.team==="wolves"?"ذئب":"قروي"}</li>`).join("")}</ul></div>`:"";
    const ls=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(n=>"تصويت: "+n)];
    const hint=hintOf(v),tabs=`<button class="tb" data-a="sh" data-t="log">السجل${voteNote&&voteNote.length?" •":""}</button>`+(ph!=="DISCUSSION"&&chat.length?`<button class="tb" data-a="sh" data-t="chat">النقاش</button>`:"")+(sc?`<button class="tb" data-a="sh" data-t="seer">كشفتَه</button>`:"")+`<button class="tb" data-a="help">القواعد</button>`;
    const vnH=voteNote&&voteNote.length?`<section class="card vote-result-card"><div class="vote-result-heading"><div><span class="vote-stage-index">BALLOT REPORT</span><h3>نتيجة التصويت</h3></div><span class="vote-result-count">${voteNote.length} سجلات</span></div><ul class="vote-result-list">${voteNote.map((r,i)=>`<li><span class="vote-result-number">${String(i+1).padStart(2,"0")}</span><span>${r}</span></li>`).join("")}</ul><p class="vote-result-foot">${G.settings.publicVotes?"التصويت العلني · أسماء المصوّتين ظاهرة":"التصويت السري · تظهر حصيلة الأصوات فقط"}</p></section>`:"";
    const body=sheet==="chat"?Chat.renderChat(false,chat,esc):sheet==="seer"?sc:vnH+`<div class="card"><div class="vote-result-heading"><h3>سجل الأحداث</h3><span class="vote-result-count">${ls.length} حدث</span></div><ul class="log">${ls.map((l,i)=>`<li><span class="event-index">${String(i+1).padStart(2,"0")}</span> ${l}</li>`).join("")||'<li class="mute">لا أحداث بعد.</li>'}</ul></div>`;
    const shH=sheet?`<div class="bk" data-a="shx"></div><div class="sheet"><button class="link" data-a="shx" style="width:100%">إغلاق</button>${body}</div>`:"";
    let html=`<div class="gs game-hub"><header class="game-topbar"><div class="game-phase"><span class="game-phase-kicker">LUNARIS · MATCH</span><strong>${{NIGHT:"الليلة "+v.night,DAWN:"الفجر",DISCUSSION:"النهار "+v.night,VOTE:"التصويت",REVOTE:"إعادة التصويت",HUNTER_SHOT:"رصاصة الصياد",GAME_OVER:"انتهت اللعبة"}[ph]}</strong></div><div class="game-status"><span id="tm" class="tag"></span><span class="tag ${me.role==="wolf"?"w":"g"}">${ROLE[me.role]}${me.alive?"":" · ميت"}</span></div></header><div class="hint">${hint}</div>${ph==="GAME_OVER"?"":`<div class="mid game-arena">${ring(v)}</div>`}<section class="act game-actions${ph==="GAME_OVER"?" full":""}">${b}${Chat.renderWolfChat(v,remote,wc,esc)}${Chat.renderDeadChat(v,remote,dc,esc)}</section><nav class="tabs game-tabs" aria-label="أدوات المباراة">${tabs}</nav></div>${shH}`;
    if(ph==="GAME_OVER"){
      const summary=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(x=>"تصويت: "+x)];
      html=html.replace('<div class="act full">','<div class="act full"><details class="card"><summary>ملخص الليالي والتصويت</summary><ul class="log" style="max-height:30dvh">'+summary.map(l=>`<li>${l}</li>`).join("")+'</ul></details>');
    }
    return html;
  }
  return game();
}
window.LunarisGamePage={render};
})();