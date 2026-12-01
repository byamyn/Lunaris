(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d = "") { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } }
  };

  const ROLE = { wolf: "ذئب", villager: "قروي", seer: "عرّافة", witch: "ساحرة", hunter: "صياد", guard: "حارس" };
  const ROLE_DESC = {
    wolf: "اخطف ضحية كل ليلة مع بقية الذئاب، واخدع القرية نهاراً. تفوز بتساوي عددكم مع البقية.",
    villager: "لا قوة خاصة لك إلا عقلك. ناقش وصوّت لإعدام الذئاب.",
    seer: "تكشف فريق لاعب واحد كل ليلة: قروي أم ذئب. استعمل معرفتك بحكمة.",
    witch: "جرعة إنقاذ وجرعة سم، مرة واحدة لكل منهما طوال المباراة. تعرف ضحية الذئاب قبل الفجر.",
    hunter: "عند موتك بأي طريقة تطلق رصاصة أخيرة على من تشك فيه.",
    guard: "تحمي لاعباً كل ليلة (حتى نفسك) من الذئاب فقط، ولا تحمي الشخص نفسه ليلتين متتاليتين."
  };
  const TEAM = { village: "القرويون", wolves: "الذئاب" };
  const ERRORS = {
    invalid_name: "اكتب اسماً صحيحاً.", already_in_room: "أنت في غرفة بالفعل.", room_not_found: "لا توجد غرفة بهذا الرمز.",
    game_in_progress: "اللعبة بدأت بالفعل.", not_friends: "يمكنك دعوة أصدقائك المقبولين فقط.", user_offline: "لا يمكن دعوة صديق غير متصل.", invalid_target: "لا يمكن دعوة هذا اللاعب.", already_in_room: "هذا اللاعب في غرفة بالفعل.", not_in_room: "أنت لست داخل غرفة.", room_full: "الغرفة ممتلئة.", not_host: "هذا للمضيف فقط.",
    not_enough_players: "تحتاج 6 لاعبين على الأقل.", rate_limited: "أبطئ قليلاً.", chat_forbidden: "لا يمكنك الكتابة هنا الآن.",
    wrong_phase: "ليس وقت هذا الفعل.", not_allowed: "هذا الفعل غير متاح لك.", already_acted: "فعلتَ هذا بالفعل.",
    invalid_target: "هدف غير صالح.", potion_unavailable: "الجرعة غير متاحة.", empty: "اكتب رسالة أولاً.",
    server_error: "خطأ في الخادم، حاول مجدداً.", unauthorized: "تعذّر تسجيل الدخول.", room_conflict: "تغيّرت حالة الغرفة، حدّث الصفحة وحاول مجدداً."
  };

  /* ───── connection ───── */
  if (!window.LunarisRealtime?.create) {
    $("#screen").innerHTML = '<div class="card"><h2>الخادم غير متاح</h2><p class="muted">تعذّر تحميل اتصال اللعبة. أعد تحميل الصفحة.</p></div>';
    return;
  }
  const socket = window.LunarisRealtime.create();

  const S = {
    msg: null, offset: 0, total: 1, chat: [], tab: "day", pick: null, witchSave: false,
    reveal: false, showLobby: false, pendingInvite: null, inviteFriends: null, muted: store.get("lunaris_muted") === "1", lastPhase: null, lastDeadline: null, lastStatus: null
  };

  const send = (event, payload) => new Promise(resolve => {
    socket.emit(event, payload, res => {
      if (!res || res.ok === false) toast(ERRORS[res?.error] || "تعذّر تنفيذ الطلب.");
      resolve(res);
    });
  });

  let autoJoinAttempted = false;
  let autoCreateAttempted = false;
  socket.on("connect", () => {
    $("#conn").hidden = true;
    const savedName = store.get("lunaris_player_name") || store.get("lunaris_name") || "لاعب جديد";
    store.set("lunaris_name", savedName);
    const sharedCode = decodeURIComponent(location.hash.slice(1)).toUpperCase();
    if (new URLSearchParams(location.search).get("create") === "1" && !autoCreateAttempted) {
      autoCreateAttempted = true;
      send("room:create", { name: savedName }).then(result => {
        if (result?.ok) history.replaceState(null, "", "/play");
      });
    } else if (!autoJoinAttempted && /^[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(sharedCode)) {
      autoJoinAttempted = true;
      send("room:join", { name: savedName, code: sharedCode }).then(result => {
        if (result?.ok) history.replaceState(null, "", "/play");
      });
    }
  });
  socket.on("disconnect", () => { $("#conn").hidden = false; });
  socket.on("connect_error", e => { $("#conn").hidden = false; if (e.message === "unauthorized") toast(ERRORS.unauthorized); });

  socket.on("state", msg => {
    if (!msg.room) { S.msg = null; S.chat = []; S.reveal = false; S.lastStatus = null; render(); return; }
    S.offset = msg.serverNow - Date.now();
    const status = msg.room.status, v = msg.view;
    if (status === "PLAYING" && S.lastStatus !== "PLAYING") {
      S.chat = []; S.reveal = true; S.showLobby = false; S.tab = "day";
      if (store.get("lunaris_tut") !== "1") { store.set("lunaris_tut", "1"); S.tutorial = true; }
    }
    if (v) {
      if (v.phase !== S.lastPhase) { S.pick = null; S.witchSave = false; phaseSound(v.phase); }
      if (v.deadline !== S.lastDeadline) { S.total = Math.max(1000, (v.deadline ?? 0) - msg.serverNow); S.lastDeadline = v.deadline; }
      S.lastPhase = v.phase;
    }
    S.lastStatus = status; S.msg = msg;
    render();
  });
  socket.on("chat:msg", m => { S.chat.push(m); if (S.chat.length > 200) S.chat.shift(); renderChat(); });
  socket.on("chat:history", list => { S.chat = Array.isArray(list) ? list : []; renderChat(); });
  socket.on("room:invite:received", invite => { if (!invite || !/^[A-Z0-9]{4}-[0-9]{3}$/.test(invite.roomCode || "")) return; S.pendingInvite = invite; S.inviteFriends = null; renderOverlay(); tone(660, .2); tone(880, .25, .22); });

  /* ───── helpers ───── */
  let toastTimer;
  function toast(text) {
    const t = $("#toast"); t.textContent = text; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }
  let ctx = null;
  function tone(freq, dur = .25, delay = 0) {
    if (S.muted) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.type = "sine"; o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + delay;
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.12, t0 + .03);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.start(t0); o.stop(t0 + dur + .05);
    } catch { /* audio unavailable */ }
  }
  function phaseSound(p) {
    if (p === "NIGHT") { tone(220, .5); tone(165, .6, .25); }
    else if (p === "DAWN") { tone(392, .35); tone(523, .5, .2); }
    else if (p === "VOTE" || p === "REVOTE") tone(440, .2);
    else if (p === "GAME_OVER") { tone(523, .3); tone(659, .3, .25); tone(784, .6, .5); }
  }
  const name = (v, id) => esc(v.players.find(p => p.id === id)?.name ?? "؟");
  const roleOf = (v, id) => v.players.find(p => p.id === id)?.role ?? null;

  function logLine(v, e) {
    switch (e.kind) {
      case "dawn": return e.peaceful ? "طلع الفجر وعاشت القرية ليلة هادئة." : "طلع الفجر على خبر مؤلم…";
      case "death": {
        const why = { night: "قُتل في الليل", execution: "أُعدم بقرار القرية", hunter: "سقط برصاصة الصياد", left: "انسحب من اللعبة" }[e.reason];
        return `${name(v, e.id)} (${ROLE[e.role]}) ${why}.`;
      }
      case "revote": return `تعادلت الأصوات: إعادة التصويت بين ${e.candidates.map(id => name(v, id)).join(" و")}.`;
      case "no_execution": return "لا إعدام اليوم.";
      case "hunter_skipped": return `${name(v, e.id)} لم يطلق رصاصته.`;
      case "game_over": return `انتهت اللعبة: فاز ${TEAM[e.winner]}.`;
      default: return "";
    }
  }

  /* ───── rendering ───── */
  function render() {
    const msg = S.msg, screen = $("#screen");
    document.body.classList.toggle("night", msg?.view?.phase === "NIGHT");
    if (!msg) { screen.innerHTML = homeHtml(); $("#chat").hidden = true; renderOverlay(); return; }
    const inGame = msg.view && msg.room.status !== "LOBBY" && !(msg.room.status === "FINISHED" && S.showLobby);
    screen.innerHTML = inGame ? gameHtml(msg) : lobbyHtml(msg.room);
    $("#chat").hidden = false;
    renderChat(); renderOverlay(); tickTimer();
  }

  function homeHtml() {
    const hash = decodeURIComponent(location.hash.slice(1)).toUpperCase().replace(/[^A-Z0-9-]/g, "");
    return `<div class="card">
      <h1>في هذه القرية، الحقيقة لا تنام</h1>
      <p class="muted">6–18 لاعباً. أنشئ غرفة وشارك الرمز مع أصدقائك.</p>
      <label for="nm">اسمك</label>
      <input id="nm" type="text" maxlength="20" autocomplete="nickname" value="${esc(store.get("lunaris_name") || store.get("lunaris_player_name"))}" placeholder="مثال: ليلى">
      <button class="btn btn-primary btn-block" data-act="create" style="margin-top:14px">إنشاء غرفة جديدة</button>
      <div class="divider">أو</div>
      <label for="cd">رمز الغرفة</label>
      <div class="row"><input id="cd" type="text" dir="ltr" maxlength="10" value="${esc(hash)}" placeholder="LUNA-284" autocapitalize="characters">
      <button class="btn" data-act="join">دخول</button></div></div>`;
  }

  function lobbyHtml(room) {
    const me = room.members.find(m => m.id === myId());
    const isHost = me?.isHost, n = room.members.length, s = room.settings;
    const link = `${location.origin}/play#${room.code}`;
    const opts = (vals, cur, unit) => vals.map(x => `<option value="${x}"${x === cur ? " selected" : ""}>${x} ${unit}</option>`).join("");
    const settings = isHost && room.status !== "PLAYING" ? `<div class="card"><h3>إعدادات المضيف</h3>
      <label for="s-d">مدة النقاش</label><select id="s-d" data-set="discussionSec">${opts([60, 90, 120, 180, 240], s.discussionSec, "ثانية")}</select>
      <label for="s-v">مدة التصويت</label><select id="s-v" data-set="voteSec">${opts([30, 45, 60, 90], s.voteSec, "ثانية")}</select>
      <label for="s-p">نوع التصويت</label><select id="s-p" data-set="publicVotes"><option value="false"${s.publicVotes ? "" : " selected"}>سري</option><option value="true"${s.publicVotes ? " selected" : ""}>علني</option></select></div>`
      : `<div class="card small muted">النقاش ${s.discussionSec} ثانية · التصويت ${s.voteSec} ثانية · ${s.publicVotes ? "تصويت علني" : "تصويت سري"}</div>`;
    const seats = room.members.map((m, i) => {
      const initials = esc((m.name || "؟").trim().slice(0, 1));
      const flags = [m.isHost ? '<span class="seat-badge host">المضيف</span>' : "", m.id === myId() ? '<span class="seat-badge you">أنت</span>' : ""].filter(Boolean).join("");
      return `<div class="lobby-seat${m.id === myId() ? " is-me" : ""}${m.connected ? "" : " is-offline"}">
        <span class="seat-avatar"><img src="/player-default.jpg" alt="" aria-hidden="true"><i class="seat-presence"></i></span>
        <span class="seat-name">${esc(m.name)}</span>
        ${flags}
      </div>`;
    }).join("");
    const emptySeats = Array.from({length: Math.max(0, Math.min(6, room.maxPlayers - n))}, () =>
      '<div class="lobby-seat seat-empty"><span class="seat-avatar">+</span><span class="seat-name">مقعد فارغ</span></div>'
    ).join("");
    return `<section class="lobby-room">
      <div class="lobby-room-head">
        <span class="lobby-kicker">الاستعداد للمواجهة</span>
        <div class="lobby-room-code"><small>رمز الغرفة</small><strong>${esc(room.code)}</strong></div>
        <div class="lobby-actions">
          <button class="btn" data-act="copy" data-link="${esc(link)}">نسخ رابط الدعوة</button>
          ${isHost && room.status === "LOBBY" && n < room.maxPlayers ? '<button class="btn" data-act="invite">دعوة صديق</button>' : ""}
          <button class="btn btn-danger" data-act="leave">مغادرة</button>
        </div>
      </div>
      <section class="lobby-board" aria-label="طاولة القرية واللاعبون">
        <div class="lobby-table"><span class="table-rune">✦</span><strong>طاولة القرية</strong><small>${n} / ${room.maxPlayers} لاعب</small></div>
        <div class="lobby-seats">${seats}${emptySeats}</div>
      </section>
      <div class="lobby-legend"><span><i class="legend-dot online"></i> متصل</span><span><i class="legend-dot offline"></i> غير متصل</span></div>
      ${settings}
      ${isHost ? `<button class="btn btn-primary btn-block lobby-start" data-act="start" ${n < room.minPlayers ? "disabled" : ""}>${n < room.minPlayers ? `نحتاج ${room.minPlayers - n} لاعبين إضافيين` : room.status === "FINISHED" ? "جولة جديدة" : "ابدأ اللعبة"}</button>`
        : '<p class="muted lobby-wait">بانتظار المضيف ليبدأ اللعبة…</p>'}
    </section>`;
  }

  function gameHtml(msg) {
    const v = msg.view, me = v.me;
    const head = `<div class="card"><div class="status"><strong>${phaseTitle(v)}</strong>
      ${me ? `<span class="tag ${me.role === "wolf" ? "wolf" : "gold"}">${ROLE[me.role]}${me.alive ? "" : " · ميت"}</span>` : ""}</div>
      ${v.deadline ? '<div class="timer" aria-hidden="true"><i id="tbar"></i></div><div class="small muted" id="ttxt"></div>' : ""}</div>`;
    let body = "";
    if (v.phase === "GAME_OVER") body = overHtml(v, msg.room);
    else if (v.phase === "NIGHT") body = nightHtml(v);
    else if (v.phase === "DAWN") body = dawnHtml(v);
    else if (v.phase === "DISCUSSION") body = `<div class="card"><h2>وقت النقاش</h2><p class="muted">من الذي تغيّر كلامه؟ من يدافع بحماس زائد؟ اكتب في الدردشة بالأسفل.</p></div>`;
    else if (v.phase === "VOTE" || v.phase === "REVOTE") body = voteHtml(v);
    else if (v.phase === "HUNTER_SHOT") body = hunterHtml(v);
    const seer = v.seerChecks?.length ? `<div class="card"><h3>ما كشفتَه</h3><ul class="log">${v.seerChecks.map(c =>
      `<li>الليلة ${c.night}: ${name(v, c.target)} ← ${c.team === "wolves" ? "ذئب" : "قروي"}</li>`).join("")}</ul></div>` : "";
    return head + body + seer + playersHtml(v) + logHtml(v);
  }

  function phaseTitle(v) {
    return { NIGHT: `الليلة ${v.night} 🌙`, DAWN: "الفجر 🌅", DISCUSSION: `النهار ${v.night} ☀️`, VOTE: "التصويت", REVOTE: "إعادة التصويت", HUNTER_SHOT: "رصاصة الصياد", GAME_OVER: "انتهت اللعبة" }[v.phase];
  }

  function grid(ids, v, { selected, counts, act }) {
    return `<div class="targets">${ids.map(id => `<button class="target" type="button" data-act="${act}" data-target="${esc(id)}" aria-pressed="${selected === id}">
      ${counts?.[id] ? `<span class="cnt">${counts[id]}</span>` : ""}${name(v, id)}</button>`).join("")}</div>`;
  }
  const confirmBtn = (label, extra = "") => `<button class="btn btn-primary btn-block" style="margin-top:12px" data-act="confirm" ${S.pick ? "" : "disabled"} ${extra}>${label}</button>`;
  const doneCard = text => `<div class="card sleep"><div class="moon" aria-hidden="true">✨</div><h2>${text}</h2><p class="muted">انتظر بقية الليل بهدوء…</p></div>`;

  function nightHtml(v) {
    const p = v.prompt;
    if (!p || p.kind === "sleep") return `<div class="card sleep"><div class="moon" aria-hidden="true">🌙</div><h2>القرية نائمة…</h2><p class="muted">أغمض عينيك ولا تُصدر صوتاً.</p></div>`;
    if (p.kind === "guard") return p.done ? doneCard("تمّت الحماية") : `<div class="card"><h2>من تحميه الليلة؟</h2><p class="muted small">يمكنك حماية نفسك، لكن ليس من حميتَه البارحة.</p>
      ${grid(p.targets, v, { selected: S.pick, act: "pick" })}${confirmBtn("تأكيد الحماية")}<button class="btn btn-block" style="margin-top:8px" data-act="pass">لا أحمي أحداً</button></div>`;
    if (p.kind === "seer") return p.done ? doneCard("تمّ الكشف") : `<div class="card"><h2>من تريد كشف فريقه؟</h2>${grid(p.targets, v, { selected: S.pick, act: "pick" })}${confirmBtn("اكشف")}<button class="btn btn-block" style="margin-top:8px" data-act="pass">تمرير</button></div>`;
    if (p.kind === "wolves") {
      const counts = {};
      for (const t of Object.values(p.teammateVotes)) counts[t] = (counts[t] || 0) + 1;
      const mv = S.pick; if (mv) counts[mv] = (counts[mv] || 0) + 1;
      const mates = Object.entries(p.teammateVotes).map(([w, t]) => `${name(v, w)} ← ${name(v, t)}`).join("، ");
      return `<div class="card"><h2>اختاروا الضحية</h2><p class="muted small">اتفقوا في دردشة الذئاب بالأسفل. الأغلبية تقرر، والتعادل يعني لا ضحية.</p>
        ${grid(p.targets, v, { selected: S.pick, counts, act: "wolf" })}${mates ? `<p class="small muted">أصوات زملائك: ${mates}</p>` : ""}</div>`;
    }
    if (p.kind === "witch") {
      if (p.done) return doneCard("اتخذتِ قرارك");
      const victim = p.victim ? `ضحية الذئاب هذه الليلة: <b>${name(v, p.victim)}</b>` : "لم يختر الذئاب ضحية الليلة.";
      return `<div class="card"><h2>قرار الساحرة</h2><p>${victim}</p>
        ${p.canSave ? `<button class="btn btn-block" data-act="wsave" aria-pressed="${S.witchSave}" style="${S.witchSave ? "border-color:var(--green)" : ""}">${S.witchSave ? "✔ سأنقذها" : "استعمل جرعة الإنقاذ"}</button>` : '<p class="muted small">جرعة الإنقاذ غير متاحة.</p>'}
        ${p.canPoison ? `<h3 style="margin-top:14px">جرعة السم (اختياري)</h3>${grid(p.poisonTargets, v, { selected: S.pick, act: "pick" })}` : '<p class="muted small">جرعة السم مستعملة.</p>'}
        <button class="btn btn-primary btn-block" style="margin-top:12px" data-act="witch">${S.witchSave || S.pick ? "تأكيد" : "لا أفعل شيئاً"}</button></div>`;
    }
    return "";
  }

  function dawnHtml(v) {
    const idx = v.log.map(e => e.kind).lastIndexOf("dawn");
    const lines = idx >= 0 ? v.log.slice(idx).filter(e => e.kind === "dawn" || e.kind === "death" || e.kind === "hunter_skipped") : [];
    return `<div class="card dawn-banner"><div class="moon" aria-hidden="true">🌅</div>${lines.map(e => `<p><b>${logLine(v, e)}</b></p>`).join("")}</div>`;
  }

  function tally(v) { const c = {}; if (v.votes) for (const t of Object.values(v.votes)) c[t] = (c[t] || 0) + 1; return c; }

  function voteHtml(v) {
    const p = v.prompt;
    if (!p || p.kind !== "vote") return `<div class="card"><h2>${v.me?.alive ? "" : "أنت ميت — "}القرية تصوّت…</h2></div>`;
    return `<div class="card"><h2>${v.phase === "REVOTE" ? "إعادة التصويت بين المتعادلين" : "صوّت لمن تشك فيه"}</h2>
      <p class="muted small">${v.votes ? "التصويت علني." : "التصويت سري."} اضغط مرة ثانية على اسمك المختار للتراجع.</p>
      ${grid(p.targets, v, { selected: v.myVote, counts: tally(v), act: "vote" })}
      <button class="btn btn-block" style="margin-top:10px" data-act="abstain">امتناع</button></div>`;
  }

  function hunterHtml(v) {
    const p = v.prompt;
    if (!p || p.kind !== "hunter") return `<div class="card sleep"><h2>الصياد يختار هدفه الأخير…</h2></div>`;
    return `<div class="card"><h2>أطلق رصاصتك الأخيرة</h2>${grid(p.targets, v, { selected: S.pick, act: "pick" })}${confirmBtn("أطلق")}</div>`;
  }

  function overHtml(v, room) {
    const win = v.winner === "village";
    return `<div class="card dawn-banner"><div class="moon" aria-hidden="true">${win ? "🏆" : "🐺"}</div><h1>فاز ${TEAM[v.winner]}!</h1>
      <ul class="plist" style="margin-top:12px">${v.players.map(p => `<li><span>${esc(p.name)}</span><span class="tag ${p.role === "wolf" ? "wolf" : ""}">${ROLE[p.role]}</span></li>`).join("")}</ul>
      <button class="btn btn-primary btn-block" style="margin-top:14px" data-act="lobby">العودة إلى الردهة</button></div>`;
  }

  function playersHtml(v) {
    const counts = v.votes ? tally(v) : {};
    return `<div class="card"><h3>القرية</h3><ul class="plist">${v.players.map(p => `<li class="${p.alive ? "" : "dead"}"><span>${esc(p.name)}${p.id === v.me?.id ? " (أنت)" : ""}</span>
      ${p.role ? `<span class="tag ${p.role === "wolf" ? "wolf" : ""}">${ROLE[p.role]}</span>` : ""}${counts[p.id] ? `<span class="tag gold">${counts[p.id]} صوت</span>` : ""}</li>`).join("")}</ul></div>`;
  }

  function logHtml(v) {
    const lines = v.log.map(e => logLine(v, e)).filter(Boolean);
    return `<details class="card"><summary>سجل الأحداث (${lines.length})</summary><ul class="log" aria-live="polite">${lines.map(l => `<li>${l}</li>`).join("") || '<li class="muted">لا أحداث بعد.</li>'}</ul></details>`;
  }

  /* chat lives outside #screen so typing is never interrupted by a re-render */
  function chatTabs() {
    const msg = S.msg; if (!msg) return [];
    const tabs = [["day", "النهار"]];
    const v = msg.view;
    if (v?.me && msg.room.status === "PLAYING") {
      if (v.me.role === "wolf") tabs.push(["wolves", "الذئاب"]);
      if (!v.me.alive) tabs.push(["dead", "الأموات"]);
    }
    return tabs;
  }
  function canWriteHint() {
    const v = S.msg?.view, room = S.msg?.room;
    if (!v || room.status !== "PLAYING") return S.tab === "day" ? "" : "غير متاحة";
    const alive = v.me?.alive, ph = v.phase;
    if (S.tab === "dead") return alive ? "للأموات فقط" : "";
    if (S.tab === "wolves") return alive && ph === "NIGHT" ? "" : "دردشة الذئاب في الليل فقط";
    if (!alive) return "الأموات يكتبون في قناتهم";
    return ["DAWN", "DISCUSSION", "VOTE", "REVOTE"].includes(ph) ? "" : "الجميع نيام… الكلام نهاراً";
  }
  function renderChat() {
    const box = $("#chat"); if (!S.msg) return;
    const tabs = chatTabs();
    if (!tabs.some(t => t[0] === S.tab)) S.tab = "day";
    const hint = canWriteHint();
    const input = box.querySelector("input");
    const keep = { val: input?.value ?? "", focus: document.activeElement === input };
    box.innerHTML = `<div class="card"><div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${k === S.tab}">${l}</button>`).join("")}</div>
      <div class="msgs" id="msgs" role="log" aria-live="polite">${S.chat.filter(m => m.channel === S.tab).map(m => `<div class="msg ${m.channel}"><b>${esc(m.from.name)}:</b> ${esc(m.text)}</div>`).join("") || '<span class="muted small">لا رسائل بعد.</span>'}</div>
      <form class="chat-form" id="chat-form"><input type="text" maxlength="300" ${hint ? "disabled" : ""} placeholder="${esc(hint || "اكتب رسالة…")}" aria-label="رسالة"><button class="btn btn-primary" ${hint ? "disabled" : ""}>إرسال</button></form></div>`;
    const m = $("#msgs"); m.scrollTop = m.scrollHeight;
    const ni = box.querySelector("input"); ni.value = keep.val; if (keep.focus && !ni.disabled) ni.focus();
  }

  /* overlays: role reveal and role tutorial */
  function renderOverlay() {
    const o = $("#overlay"), v = S.msg?.view;
    if (S.reveal && v?.me) {
      if (o.querySelector("#flip")) return; // keep the flip state across state updates
      o.hidden = false;
      o.innerHTML = `<div class="modal"><button class="flip" id="flip" aria-label="اضغط لكشف دورك"><div class="flip-in">
        <div class="face front">اضغط لكشف دورك<br>🌙</div>
        <div class="face back ${v.me.role === "wolf" ? "is-wolf" : ""}"><div class="big">${ROLE[v.me.role]}</div><p>${ROLE_DESC[v.me.role]}</p>${v.me.role === "wolf" ? `<p class="small">زملاؤك: ${v.players.filter(p => p.role === "wolf" && p.id !== v.me.id).map(p => esc(p.name)).join("، ") || "لا أحد"}</p>` : ""}</div></div></button>
        <button class="btn btn-primary btn-block" data-act="reveal-ok" id="reveal-ok" hidden>ابدأ</button></div>`;
    } else if (S.pendingInvite) {
      o.hidden = false;
      o.innerHTML = `<div class="modal card"><h2>دعوة للعب</h2><p class="muted">${esc(S.pendingInvite.inviterName || "صديق")} يدعوك إلى غرفة ${esc(S.pendingInvite.roomCode)}.</p>
        <button class="btn btn-primary btn-block" data-act="invite-accept">انضمام</button>
        <button class="btn btn-block" data-act="invite-decline" style="margin-top:8px">رفض</button></div>`;
    } else if (Array.isArray(S.inviteFriends)) {
      o.hidden = false;
      o.innerHTML = `<div class="modal card"><h2>دعوة صديق</h2>
        ${S.inviteFriends.length ? `<ul class="members">${S.inviteFriends.map(friend => `<li><span class="dot${friend.online ? "" : " off"}" title="${friend.online ? "متصل" : "غير متصل"}" aria-label="${friend.online ? "متصل" : "غير متصل"}"></span><span>${esc(friend.name || "لاعب")}</span><span class="muted small">${friend.online ? "متصل" : "غير متصل"}</span><button class="btn" data-act="invite-send" data-user="${esc(friend.id)}" ${friend.online ? "" : "disabled"}>${friend.online ? "دعوة" : "غير متصل"}</button></li>`).join("")}</ul>` : '<p class="muted">لا يوجد أصدقاء لإضافتهم بعد.</p>'}
        <button class="btn btn-block" data-act="invite-close" style="margin-top:10px">إغلاق</button></div>`;
    } else if (S.tutorial) {
      o.hidden = false;
      o.innerHTML = `<div class="modal card"><h2>أدوار القرية</h2>${Object.keys(ROLE).map(r => `<details><summary>${ROLE[r]}</summary><p class="muted">${ROLE_DESC[r]}</p></details>`).join("")}
        <p class="small muted">الليل: حارس ← عرّافة ← ذئاب ← ساحرة. ثم فجر، نقاش، تصويت. يفوز القرويون بموت كل الذئاب، والذئاب بتساوي العدد.</p>
        <button class="btn btn-primary btn-block" data-act="tut-close">فهمت</button></div>`;
    } else { o.hidden = true; o.innerHTML = ""; }
  }

  /* timer bar */
  function tickTimer() {
    const v = S.msg?.view, bar = $("#tbar"), txt = $("#ttxt");
    if (!v?.deadline || !bar) return;
    const left = Math.max(0, v.deadline - (Date.now() + S.offset));
    bar.style.transform = `scaleX(${Math.min(1, left / S.total)})`;
    if (txt) txt.textContent = `${Math.ceil(left / 1000)} ثانية`;
  }
  setInterval(tickTimer, 250);

  function myId() { return S.userId || S.msg?.view?.me?.id; }
  socket.on("server:ready", p => { S.userId = p.userId; if (S.msg) render(); });

  /* ───── interaction (event delegation) ───── */
  const action = (type, extra = {}) => send("game:action", { type, ...extra });

  document.addEventListener("click", e => {
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) { S.tab = tabBtn.dataset.tab; renderChat(); return; }
    if (e.target.closest("#flip")) { $("#flip").classList.add("open"); $("#reveal-ok").hidden = false; tone(330, .4); return; }
    const el = e.target.closest("[data-act]"); if (!el) return;
    const v = S.msg?.view, t = el.dataset.target;
    switch (el.dataset.act) {
      case "create": case "join": {
        const nm = $("#nm").value.trim(); store.set("lunaris_name", nm);
        if (el.dataset.act === "create") send("room:create", { name: nm });
        else send("room:join", { name: nm, code: $("#cd").value.trim() }).then(r => { if (r?.ok) history.replaceState(null, "", "/play"); });
        break;
      }
      case "copy": navigator.clipboard?.writeText(el.dataset.link).then(() => toast("تم نسخ الرابط"), () => toast(el.dataset.link)); break;
      case "invite":
        S.inviteFriends = []; renderOverlay();
        socket.getFriends().then(friends => { S.inviteFriends = friends.filter(friend => friend.id !== myId()); renderOverlay(); })
          .catch(() => { S.inviteFriends = []; toast("تعذّر تحميل قائمة الأصدقاء."); renderOverlay(); });
        break;
      case "invite-send":
        send("room:invite", { userId: el.dataset.user }).then(result => {
          if (result?.ok) { toast("تم إرسال الدعوة."); S.inviteFriends = null; renderOverlay(); }
        });
        break;
      case "invite-close": S.inviteFriends = null; renderOverlay(); break;
      case "invite-accept": {
        const invite = S.pendingInvite; if (!invite) break;
        const nm = store.get("lunaris_player_name") || store.get("lunaris_name") || "لاعب جديد";
        send("room:join", { name: nm, code: invite.roomCode }).then(result => {
          if (result?.ok) { S.pendingInvite = null; history.replaceState(null, "", "/play"); renderOverlay(); }
        });
        break;
      }
      case "invite-decline": S.pendingInvite = null; renderOverlay(); break;
      case "leave": send("room:leave", {}); history.replaceState(null, "", "/play"); break;
      case "start": send("room:start", {}); break;
      case "lobby": S.showLobby = true; render(); break;
      case "pick": S.pick = S.pick === t ? null : t; render(); break;
      case "confirm": {
        const kind = v.prompt?.kind;
        if (!S.pick || !kind) break;
        const type = { guard: "GUARD", seer: "SEER", hunter: "HUNTER_SHOOT" }[kind];
        if (type) action(type, { target: S.pick }).then(() => { S.pick = null; });
        break;
      }
      case "pass": action(v.prompt.kind === "guard" ? "GUARD" : "SEER", { target: null }); break;
      case "wolf": S.pick = t; render(); action("WOLF_VOTE", { target: t }); break;
      case "vote": action("VOTE", { target: v.myVote === t ? null : t }); break;
      case "abstain": action("VOTE", { target: null }); break;
      case "wsave": S.witchSave = !S.witchSave; render(); break;
      case "witch": action("WITCH", { save: S.witchSave, poison: S.pick }).then(r => { if (r?.ok) { S.pick = null; S.witchSave = false; } }); break;
      case "reveal-ok": S.reveal = false; render(); break;
      case "tut-close": S.tutorial = false; render(); break;
    }
  });

  document.addEventListener("change", e => {
    const key = e.target.dataset?.set; if (!key) return;
    const val = key === "publicVotes" ? e.target.value === "true" : Number(e.target.value);
    send("room:settings", { [key]: val });
  });

  document.addEventListener("submit", e => {
    if (e.target.id !== "chat-form") return;
    e.preventDefault();
    const input = e.target.querySelector("input"), text = input.value.trim();
    if (!text) return;
    send("chat:send", { channel: S.tab, text }).then(r => { if (r?.ok) { input.value = ""; } });
  });

  $("#btn-help").addEventListener("click", () => { S.tutorial = true; renderOverlay(); });
  const soundBtn = $("#btn-sound");
  const syncSound = () => { soundBtn.textContent = S.muted ? "🔇" : "🔊"; soundBtn.setAttribute("aria-pressed", String(S.muted)); soundBtn.setAttribute("aria-label", S.muted ? "تشغيل الصوت" : "كتم الصوت"); };
  soundBtn.addEventListener("click", () => { S.muted = !S.muted; store.set("lunaris_muted", S.muted ? "1" : "0"); syncSound(); });
  syncSound();
  render();
})();
