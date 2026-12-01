
const FIXED_ROLE_DISTRIBUTION = {
    6: { wolves: 1, villagers: 2, seer: 1, witch: 1, hunter: 0, guard: 1 },
    7: { wolves: 2, villagers: 2, seer: 1, witch: 1, hunter: 0, guard: 1 },
    8: { wolves: 2, villagers: 2, seer: 1, witch: 1, hunter: 1, guard: 1 },
    9: { wolves: 2, villagers: 3, seer: 1, witch: 1, hunter: 1, guard: 1 },
    10: { wolves: 2, villagers: 4, seer: 1, witch: 1, hunter: 1, guard: 1 },
    11: { wolves: 3, villagers: 4, seer: 1, witch: 1, hunter: 1, guard: 1 },
    12: { wolves: 3, villagers: 5, seer: 1, witch: 1, hunter: 1, guard: 1 },
    13: { wolves: 3, villagers: 6, seer: 1, witch: 1, hunter: 1, guard: 1 },
    14: { wolves: 3, villagers: 7, seer: 1, witch: 1, hunter: 1, guard: 1 },
    15: { wolves: 4, villagers: 7, seer: 1, witch: 1, hunter: 1, guard: 1 },
    16: { wolves: 4, villagers: 8, seer: 1, witch: 1, hunter: 1, guard: 1 },
    17: { wolves: 4, villagers: 9, seer: 1, witch: 1, hunter: 1, guard: 1 },
    18: { wolves: 4, villagers: 10, seer: 1, witch: 1, hunter: 1, guard: 1 }
};
function getRoleDistribution(playerCount) {
    const distribution = FIXED_ROLE_DISTRIBUTION[playerCount];
    if (!distribution)
        throw new RangeError("Lunaris supports 6 to 18 players.");
    const total = Object.values(distribution).reduce((sum, count) => sum + count, 0);
    if (total !== playerCount)
        throw new Error("Invalid fixed role distribution.");
    return { ...distribution };
}
function createRoleDeck(playerCount) {
    const d = getRoleDistribution(playerCount);
    return [
        ...Array(d.wolves).fill("wolf"),
        ...Array(d.villagers).fill("villager"),
        ...Array(d.seer).fill("seer"),
        ...Array(d.witch).fill("witch"),
        ...Array(d.hunter).fill("hunter"),
        ...Array(d.guard).fill("guard")
    ];
}
function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
function assignRoles(playerCount, random = Math.random) {
    return shuffle(createRoleDeck(playerCount), random);
}
function getWinner(aliveRoles) {
    const wolves = aliveRoles.filter(role => role === "wolf").length;
    if (wolves === 0)
        return "village";
    const village = aliveRoles.length - wolves;
    return wolves >= village ? "wolves" : null;
}
function resolveVote(votes, eligibleVoters) {
    const counts = new Map();
    for (const voterId of eligibleVoters) {
        const targetId = votes[voterId];
        if (targetId)
            counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
    if (counts.size === 0)
        return { executedPlayerId: null, tiedPlayerIds: [] };
    const highest = Math.max(...counts.values());
    const leaders = [...counts.entries()].filter(([, count]) => count === highest).map(([id]) => id).sort();
    return leaders.length === 1
        ? { executedPlayerId: leaders[0], tiedPlayerIds: [] }
        : { executedPlayerId: null, tiedPlayerIds: leaders };
}
function resolveNightOutcome(input) {
    const protectedFromWolves = input.wolfTargetId !== null && input.wolfTargetId === input.guardedPlayerId;
    const saved = input.wolfTargetId !== null && input.wolfTargetId === input.witchSaveTargetId;
    return {
        victimId: protectedFromWolves || saved ? null : input.wolfTargetId,
        poisonedPlayerId: input.witchPoisonTargetId
    };
}
function canGuardTarget(targetId, previousNightTargetId, alivePlayerIds) {
    return alivePlayerIds.includes(targetId) && targetId !== previousNightTargetId;
}

const DEFAULT_SETTINGS = {
    nightStepMs: 20_000, dawnMs: 6_000, discussionMs: 120_000,
    voteMs: 45_000, hunterMs: 20_000, publicVotes: false, revealRoles: true
};
/* ───────────── Helpers ───────────── */
const aliveIds = (s) => s.players.filter(p => p.alive).map(p => p.id);
const find = (s, id) => s.players.find(p => p.id === id);
const living = (s, id) => {
    const p = find(s, id);
    return p && p.alive ? p : undefined;
};
const teamOf = (role) => (role === "wolf" ? "wolves" : "village");
const isNight = (p) => p.startsWith("NIGHT_");
function duration(s, phase) {
    const c = s.settings;
    switch (phase) {
        case "NIGHT_GUARD":
        case "NIGHT_SEER":
        case "NIGHT_WOLVES":
        case "NIGHT_WITCH": return c.nightStepMs;
        case "DAWN": return c.dawnMs;
        case "DISCUSSION": return c.discussionMs;
        case "VOTE":
        case "REVOTE": return c.voteMs;
        case "HUNTER_SHOT": return c.hunterMs;
        default: return null;
    }
}
function enter(s, phase, now) {
    s.phase = phase;
    const d = duration(s, phase);
    s.deadline = d === null ? null : now + d;
    s.done = [];
    if (phase === "NIGHT_GUARD") {
        s.guard.target = null;
        s.wolfVotes = {};
        s.wolfTarget = null;
        s.witch.save = false;
        s.witch.poison = null;
    }
    if (phase === "VOTE") {
        s.votes = {};
        s.tied = [];
    }
    if (phase === "REVOTE")
        s.votes = {};
}
function kill(s, id, reason) {
    const p = living(s, id);
    if (!p)
        return;
    p.alive = false;
    s.log.push({ kind: "death", id: p.id, role: p.role, reason });
    if (p.role === "hunter")
        s.hunterQueue.push(p.id);
}
function gameOver(s, winner) {
    s.winner = winner;
    s.phase = "GAME_OVER";
    s.deadline = null;
    s.done = [];
    s.log.push({ kind: "game_over", winner });
}
const winnerNow = (s) => getWinner(s.players.filter(p => p.alive).map(p => p.role));
/** Runs after any deaths: hunter shots first, then the win check, then the next phase. */
function settle(s, now) {
    if (s.hunterQueue.length > 0) {
        enter(s, "HUNTER_SHOT", now);
        return;
    }
    const w = winnerNow(s);
    if (w) {
        gameOver(s, w);
        return;
    }
    const next = s.resume;
    s.resume = null;
    if (next === "DAWN")
        enter(s, "DAWN", now);
    else if (next === "NIGHT") {
        s.night += 1;
        enter(s, "NIGHT_GUARD", now);
    }
}
function endNight(s, now) {
    const wt = s.wolfTarget;
    const out = resolveNightOutcome({
        wolfTargetId: wt,
        guardedPlayerId: s.guard.target,
        witchSaveTargetId: s.witch.save ? wt : null,
        witchPoisonTargetId: s.witch.poison
    });
    const dead = [...new Set([out.victimId, out.poisonedPlayerId])]
        .filter((id) => id !== null && living(s, id) !== undefined);
    s.guard.last = s.guard.target;
    s.log.push({ kind: "dawn", night: s.night, peaceful: dead.length === 0 });
    for (const id of dead)
        kill(s, id, "night");
    s.resume = "DAWN";
    settle(s, now);
}
function tally(s, now) {
    const alive = aliveIds(s);
    const valid = {};
    for (const [voter, target] of Object.entries(s.votes)) {
        if (alive.includes(voter) && alive.includes(target))
            valid[voter] = target;
    }
    const r = resolveVote(valid, alive);
    if (r.executedPlayerId) {
        s.resume = "NIGHT";
        kill(s, r.executedPlayerId, "execution");
        settle(s, now);
    }
    else if (r.tiedPlayerIds.length > 1 && s.phase === "VOTE") {
        s.tied = r.tiedPlayerIds;
        s.log.push({ kind: "revote", candidates: [...s.tied] });
        enter(s, "REVOTE", now);
    }
    else {
        s.log.push({ kind: "no_execution" });
        s.resume = "NIGHT";
        settle(s, now);
    }
}
const allVoted = (s) => aliveIds(s).every(id => s.done.includes(id));
/* ───────────── Public API ───────────── */
function createGame(input) {
    const ids = new Set(input.players.map(p => p.id));
    if (ids.size !== input.players.length)
        throw new Error("Duplicate player ids.");
    const roles = assignRoles(input.players.length, input.rng);
    const s = {
        settings: { ...DEFAULT_SETTINGS, ...input.settings },
        phase: "NIGHT_GUARD", night: 1, deadline: null,
        players: input.players.map((p, i) => ({ id: p.id, name: p.name, role: roles[i], alive: true })),
        done: [], guard: { target: null, last: null }, seerChecks: [],
        wolfVotes: {}, wolfTarget: null,
        witch: { saveUsed: false, poisonUsed: false, save: false, poison: null },
        votes: {}, tied: [], hunterQueue: [], resume: null, winner: null, log: []
    };
    enter(s, "NIGHT_GUARD", input.now);
    return s;
}
function applyAction(state, action, now) {
    if (state.phase === "GAME_OVER")
        return { ok: false, error: "game_over" };
    const s = structuredClone(state);
    const error = handle(s, action, now);
    return error ? { ok: false, error } : { ok: true, state: s };
}
function handle(s, a, now) {
    switch (a.type) {
        case "GUARD": {
            if (s.phase !== "NIGHT_GUARD")
                return "wrong_phase";
            const p = living(s, a.actor);
            if (!p || p.role !== "guard")
                return "not_allowed";
            if (s.done.includes(p.id))
                return "already_acted";
            if (a.target !== null && !canGuardTarget(a.target, s.guard.last, aliveIds(s)))
                return "invalid_target";
            s.guard.target = a.target;
            s.done.push(p.id);
            return null;
        }
        case "SEER": {
            if (s.phase !== "NIGHT_SEER")
                return "wrong_phase";
            const p = living(s, a.actor);
            if (!p || p.role !== "seer")
                return "not_allowed";
            if (s.done.includes(p.id))
                return "already_acted";
            if (a.target !== null) {
                const t = living(s, a.target);
                if (!t || t.id === p.id)
                    return "invalid_target";
                s.seerChecks.push({ night: s.night, target: t.id, team: teamOf(t.role) });
            }
            s.done.push(p.id);
            return null;
        }
        case "WOLF_VOTE": {
            if (s.phase !== "NIGHT_WOLVES")
                return "wrong_phase";
            const p = living(s, a.actor);
            if (!p || p.role !== "wolf")
                return "not_allowed";
            const t = living(s, a.target);
            if (!t || t.role === "wolf")
                return "invalid_target";
            s.wolfVotes[p.id] = t.id;
            return null;
        }
        case "WITCH": {
            if (s.phase !== "NIGHT_WITCH")
                return "wrong_phase";
            const p = living(s, a.actor);
            if (!p || p.role !== "witch")
                return "not_allowed";
            if (s.done.includes(p.id))
                return "already_acted";
            if (a.save && (s.witch.saveUsed || s.wolfTarget === null))
                return "potion_unavailable";
            if (a.poison !== null) {
                if (s.witch.poisonUsed)
                    return "potion_unavailable";
                const t = living(s, a.poison);
                if (!t || t.id === p.id)
                    return "invalid_target";
            }
            if (a.save) {
                s.witch.save = true;
                s.witch.saveUsed = true;
            }
            if (a.poison !== null) {
                s.witch.poison = a.poison;
                s.witch.poisonUsed = true;
            }
            s.done.push(p.id);
            return null;
        }
        case "VOTE": {
            if (s.phase !== "VOTE" && s.phase !== "REVOTE")
                return "wrong_phase";
            const p = living(s, a.actor);
            if (!p)
                return "not_allowed";
            if (a.target !== null) {
                if (a.target === p.id || !living(s, a.target))
                    return "invalid_target";
                if (s.phase === "REVOTE" && !s.tied.includes(a.target))
                    return "invalid_target";
                s.votes[p.id] = a.target;
            }
            else
                delete s.votes[p.id];
            if (!s.done.includes(p.id))
                s.done.push(p.id);
            if (allVoted(s))
                tally(s, now);
            return null;
        }
        case "HUNTER_SHOOT": {
            if (s.phase !== "HUNTER_SHOT")
                return "wrong_phase";
            if (s.hunterQueue[0] !== a.actor)
                return "not_allowed";
            const t = living(s, a.target);
            if (!t || t.id === a.actor)
                return "invalid_target";
            s.hunterQueue.shift();
            kill(s, t.id, "hunter");
            settle(s, now);
            return null;
        }
        case "LEAVE": {
            const p = living(s, a.actor);
            if (!p)
                return "not_allowed";
            kill(s, p.id, "left");
            if (s.phase === "VOTE" || s.phase === "REVOTE") {
                if (allVoted(s))
                    tally(s, now);
            }
            if (s.phase !== "GAME_OVER" && s.hunterQueue.length === 0) {
                const w = winnerNow(s);
                if (w)
                    gameOver(s, w);
            }
            return null;
        }
        case "TIMEOUT": {
            if (s.deadline === null || now < s.deadline)
                return "too_early";
            switch (s.phase) {
                case "NIGHT_GUARD":
                    enter(s, "NIGHT_SEER", now);
                    break;
                case "NIGHT_SEER":
                    enter(s, "NIGHT_WOLVES", now);
                    break;
                case "NIGHT_WOLVES": {
                    const wolves = s.players.filter(p => p.alive && p.role === "wolf").map(p => p.id);
                    s.wolfTarget = resolveVote(s.wolfVotes, wolves).executedPlayerId;
                    enter(s, "NIGHT_WITCH", now);
                    break;
                }
                case "NIGHT_WITCH":
                    endNight(s, now);
                    break;
                case "DAWN":
                    enter(s, "DISCUSSION", now);
                    break;
                case "DISCUSSION":
                    enter(s, "VOTE", now);
                    break;
                case "VOTE":
                case "REVOTE":
                    tally(s, now);
                    break;
                case "HUNTER_SHOT": {
                    const id = s.hunterQueue.shift();
                    if (id)
                        s.log.push({ kind: "hunter_skipped", id });
                    settle(s, now);
                    break;
                }
                default: return "wrong_phase";
            }
            return null;
        }
    }
}
function viewFor(s, viewerId) {
    const me = find(s, viewerId);
    const over = s.phase === "GAME_OVER";
    const aliveWolf = me?.alive === true && me.role === "wolf";
    const alive = aliveIds(s);
    const players = s.players.map(p => ({
        id: p.id, name: p.name, alive: p.alive,
        role: (!p.alive && s.settings.revealRoles) || over || p.id === viewerId || (aliveWolf && p.role === "wolf") ? p.role : null
    }));
    let prompt = null;
    if (me) {
        const done = s.done.includes(me.id);
        if (isNight(s.phase) && me.alive) {
            prompt = { kind: "sleep" };
            if (s.phase === "NIGHT_GUARD" && me.role === "guard") {
                prompt = { kind: "guard", done, targets: alive.filter(id => canGuardTarget(id, s.guard.last, alive)) };
            }
            else if (s.phase === "NIGHT_SEER" && me.role === "seer") {
                prompt = { kind: "seer", done, targets: alive.filter(id => id !== me.id) };
            }
            else if (s.phase === "NIGHT_WOLVES" && me.role === "wolf") {
                const teammateVotes = {};
                for (const [w, t] of Object.entries(s.wolfVotes))
                    if (w !== me.id)
                        teammateVotes[w] = t;
                prompt = {
                    kind: "wolves", teammateVotes,
                    targets: s.players.filter(p => p.alive && p.role !== "wolf").map(p => p.id)
                };
            }
            else if (s.phase === "NIGHT_WITCH" && me.role === "witch") {
                prompt = {
                    kind: "witch", done, victim: s.wolfTarget,
                    canSave: !s.witch.saveUsed && s.wolfTarget !== null,
                    canPoison: !s.witch.poisonUsed,
                    poisonTargets: alive.filter(id => id !== me.id)
                };
            }
        }
        else if ((s.phase === "VOTE" || s.phase === "REVOTE") && me.alive) {
            const pool = s.phase === "REVOTE" ? s.tied : alive;
            prompt = { kind: "vote", done, targets: pool.filter(id => id !== me.id) };
        }
        else if (s.phase === "HUNTER_SHOT" && s.hunterQueue[0] === me.id) {
            prompt = { kind: "hunter", targets: alive.filter(id => id !== me.id) };
        }
    }
    const voting = s.phase === "VOTE" || s.phase === "REVOTE";
    return {
        phase: isNight(s.phase) ? "NIGHT" : s.phase,
        night: s.night,
        deadline: s.deadline,
        winner: s.winner,
        me: me ? { id: me.id, role: me.role, alive: me.alive } : null,
        players,
        prompt,
        myVote: me && voting ? (s.votes[me.id] ?? null) : null,
        votes: voting && s.settings.publicVotes ? { ...s.votes } : null,
        seerChecks: me?.role === "seer" ? s.seerChecks.map(c => ({ ...c })) : null,
        log: s.log.map(e => (e.kind === "death" && !s.settings.revealRoles && !over ? { ...e, role: null } : { ...e }))
    };
}


(()=>{
"use strict";
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ROLE={wolf:"ذئب",villager:"قروي",seer:"عرّافة",witch:"ساحرة",hunter:"صياد",guard:"حارس"};
const DESC={wolf:"اخطف ضحية كل ليلة مع زميلك، واخدع القرية نهاراً. تفوز بتساوي العدد.",villager:"لا قوة لك إلا عقلك. ناقش وصوّت لإعدام الذئاب.",seer:"تكشف فريق لاعب كل ليلة: قروي أم ذئب.",witch:"جرعة إنقاذ وجرعة سم، مرة واحدة لكل منهما. تعرفين الضحية قبل الفجر.",hunter:"إذا متّ بأي طريقة تطلق رصاصة أخيرة.",guard:"تحمي لاعباً كل ليلة (حتى نفسك) من الذئاب فقط، وليس نفس الشخص ليلتين متتاليتين."};
const NAMES=["ليلى","عمر","سلمى","يوسف","نور","خالد","هدى","زياد","مريم","كريم","رنا","طارق","جود","ماجد","دانة","فارس","ريم","بدر","لينا","سامي"];
let ME="me",app=$("#app"),ov=$("#ov");
let G=null,chat=[],heat={},pick=null,say=null,wsave=false,reveal=false,help=false,running=false,talked=-1,ballots={},voteNote=null,notes=[],suspects=new Set(),seerSus=null,prevDead=new Set(),lastPh=null,fresh=[],rec=false,mute=false;try{mute=localStorage.getItem("lg_mute")==="1"}catch{}
let HOST=true,RM=null,ROST=[],scr="login",code="",cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1,pub:0},myName="",skip=new Set(),err="",joined=false,bct=0,net=false,nt=0,LB=null,myAv="🐺",rooms=[],lbOn=0,sheet="",lastVN="",pph="",lastK="",lastT=0,wl=0,wc=[],dc=[];try{myName=localStorage.getItem("lg_name")||"";myAv=localStorage.getItem("lg_av")||"🐺"}catch{}
const vib=p=>{try{!mute&&navigator.vibrate&&navigator.vibrate(p)}catch{}};
const AV=["🐺","🦉","🦊","🐻","🦌","🐗","🦅","🌙"];
const isH=id=>!String(id).startsWith("bot_");
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),rnd=a=>a[Math.floor(Math.random()*a.length)];
const pr=()=>viewFor(G,ME),nm=id=>esc(G.players.find(p=>p.id===id).name),rl=id=>G.players.find(p=>p.id===id).role;
const alive=()=>G.players.filter(p=>p.alive),aids=()=>alive().map(p=>p.id),bots=r=>alive().filter(p=>!isH(p.id)&&(!r||p.role===r));
let ac=null;
function tone(f,d=.25,w=0,ty="sine"){if(mute)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.value=f;o.connect(g);g.connect(ac.destination);const s=ac.currentTime+w;g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(.1,s+.03);g.gain.exponentialRampToValueAtTime(.0001,s+d);o.start(s);o.stop(s+d+.05)}catch{}}
const sfx={night(){tone(196,.6);tone(147,.7,.3)},dawn(){tone(392,.4);tone(523,.6,.25)},death(){tone(130,.55,0,"sawtooth")},vote(){tone(440,.15)},win(){[523,659,784].forEach((f,i)=>tone(f,.4,i*.22))},lose(){[330,262,196].forEach((f,i)=>tone(f,.5,i*.3))},tap(){tone(660,.07)}};
function stat(w){try{const hh=JSON.parse(localStorage.getItem("lg_hist")||"[]");hh.unshift({t:Date.now(),r:G?G.players.find(p=>p.id===ME).role:"",w:!!w});localStorage.setItem("lg_hist",JSON.stringify(hh.slice(0,30)));const s=JSON.parse(localStorage.getItem("lg_stats")||"{}");s.p=(s.p||0)+1;if(w)s.w=(s.w||0)+1;localStorage.setItem("lg_stats",JSON.stringify(s))}catch{}}
function stats(){try{const s=JSON.parse(localStorage.getItem("lg_stats")||"{}");return s.p?`سجلّك: فزتَ ${s.w||0} من ${s.p} مباراة`:""}catch{return""}}
function summarize(){const g={},ab=[];for(const[v,x]of Object.entries(ballots)){if(x)(g[x]=g[x]||[]).push(nm(v));else ab.push(nm(v))}
  const rows=Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([x,vs])=>G.settings.publicVotes?`${nm(x)} ← ${vs.join("، ")}`:`${nm(x)}: ${vs.length} صوت`);if(ab.length)rows.push("امتنع: "+ab.join("، "));
  voteNote=rows;notes.push(...rows);ballots={}}
function dispatch(a){const before=G.phase;const nw=Date.now(),r=applyAction(G,a,a.type==="TIMEOUT"?Math.max(nw,G.deadline||0):nw);if(!r.ok){console.warn(a.type,r.error);return false}G=r.state;
  if(a.type==="VOTE")ballots[a.actor]=a.target;
  if((before==="VOTE"||before==="REVOTE")&&G.phase!==before)summarize();
  else if((G.phase==="VOTE"||G.phase==="REVOTE")&&G.phase!==before)ballots={};
  bc();return true}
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
  if(running||!G||!HOST)return;running=true;
  try{for(;;){
    const ph=G.phase;
    if(ph==="GAME_OVER"){bc();render();break}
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
function bc(){if(!HOST||!RM||bct||!G)return;bct=setTimeout(()=>{bct=0;if(!G)return;const g={...G,log:G.log.slice(-12)},d={G:g,vn:voteNote,nt:notes.slice(-6)};while(JSON.stringify(d).length>3600&&g.log.length>3)g.log=g.log.slice(2);RM.emit("st",d)},60)}
function bl(back){RM&&RM.emit("lobby",{r:ROST,c:cfg,back:!!back});adv()}
function adv(){try{if(LB&&HOST&&RM&&cfg.pub)LB.presence({rm:{c:code,h:myName,n:ROST.length,cap:cfg.n,s:G?1:0}})}catch{}}
async function initLB(){err="";rooms=[];scr="rooms";render();if(!LB){LB=await claude.use("room")}if(!LB){err="قائمة الغرف غير متاحة: افتح اللعبة من حساب claude.ai";render();return}
  if(!lbOn){lbOn=1;LB.onPeers(c=>{rooms=c.peers.filter(p=>!p.isMe&&p.presence&&p.presence.rm&&!p.presence.rm.s).map(p=>p.presence.rm);if(scr==="rooms")render()})}}
const avRow=()=>`<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:10px">${AV.map((x,i)=>`<button class="avb${x===myAv?" on":""}" data-a="av" data-t="${i}" aria-label="صورة ${i+1}">${x}</button>`).join("")}</div>`;
function post(n,x){chat.push({n,t:x});RM&&RM.emit("chat",{n,t:x})}
function hear(x,n){if(!G)return;for(const p of G.players)if(!isH(p.id)&&p.alive&&x.includes(p.name))accuse(p.id,2);botReply(x,n)}
function rs(){sheet="";lastVN="";pph="";chat=[];wc=[];dc=[];heat={};talked=-1;pick=null;ballots={};voteNote=null;notes=[];suspects=new Set();seerSus=null;prevDead=new Set();lastPh=null;rec=false;fresh=[];skip=new Set()}
const clean=s=>String(s||"").replace(/[<>&"']/g,"").trim().slice(0,14);
function leave(){try{LB&&LB.presence({rm:null})}catch{}try{RM&&RM.leave()}catch{}RM=null;HOST=true;joined=false}
function wire(){
  RM.on("hello",m=>{const d=m.data||{};if(m.sameTab)ME=m.peer;if(!HOST)return;const has=ROST.some(r=>r.id===m.peer);
    if(G){if(!has)RM.emit("lobby",{busy:m.peer});return}
    if(!has){if(ROST.length>=18)return;let n=clean(d.n)||"لاعب";while(ROST.some(r=>r.name===n))n+="٢";ROST.push({id:m.peer,name:n,a:AV.includes(d.a)?d.a:"🐺"})}bl();render()});
  RM.on("lobby",m=>{if(HOST||m.sameTab)return;const d=m.data||{};
    if(d.busy){if(d.busy===ME){err="المباراة بدأت بالفعل في هذه الغرفة";leave();scr="lobby";render()}return}
    if(d.back)G=null;else if(G)return;ROST=d.r||[];cfg=d.c||cfg;joined=true;scr="wait";render()});
  RM.on("st",m=>{if(HOST||m.sameTab)return;const d=m.data;if(!d||!d.G)return;
    if(!G&&d.G.phase==="GAME_OVER")return;
    if(!G){rs();reveal=true}G=d.G;voteNote=d.vn||null;notes=d.nt||[];scr="game";render()});
  RM.on("act",m=>{if(!HOST||!G||m.sameTab)return;const a=m.data||{};
    if(a.type==="SKIP"){skip.add(m.peer);return}
    if(!["GUARD","SEER","WOLF_VOTE","WITCH","VOTE","HUNTER_SHOOT"].includes(a.type)||a.actor!==m.peer)return;
    if(dispatch(a)){render();loop()}});
  RM.on("chat",m=>{if(m.sameTab)return;const d=m.data||{},n=(HOST&&ROST.find(r=>r.id===m.peer)||{}).name||clean(d.n)||"لاعب",x=String(d.t||"").slice(0,120);if(!x)return;
    chat.push({n,t:x});if(HOST)hear(x,n);render()});
  RM.onConnection(c=>{clearTimeout(nt);if(c){net=false;render()}else nt=setTimeout(()=>{net=true;render()},2000)});
  RM.on("wchat",m=>{if(m.sameTab)return;const d=m.data||{};wc.push({n:clean(d.n)||"لاعب",t:String(d.t||"").slice(0,120)});render()});
  RM.on("dchat",m=>{if(m.sameTab)return;const d=m.data||{};dc.push({n:clean(d.n)||"لاعب",t:String(d.t||"").slice(0,120)});render()});
  RM.onPeers(c=>{if(!HOST)return;for(const p of c.left){if(!ROST.some(r=>r.id===p.peer))continue;
    if(G){if(G.players.find(q=>q.id===p.peer&&q.alive)&&dispatch({type:"LEAVE",actor:p.peer})){render();loop()}}
    else{ROST=ROST.filter(r=>r.id!==p.peer);bl();render()}}})
}
async function connect(c,host){
  if(!globalThis.claude||typeof globalThis.claude.use!=="function"){err="الاتصال بالغرف يحتاج إلى ربط خادم Lunaris؛ هذه النسخة تعمل حالياً دون خدمة الغرف.";render();return}
  const room=await globalThis.claude.use("room");
  LB=room;if(!room){err="الغرف غير متاحة: افتح اللعبة من حساب claude.ai مسجّلاً الدخول";render();return}
  try{RM=await room.join("lg-"+c)}catch(e){err="تعذّر الدخول إلى الغرفة";render();return}
  HOST=host;code=c;ROST=[];joined=false;if(host)scr="wait";wire();render();await RM.emit("hello",{n:myName,a:myAv});
  if(!host)setTimeout(()=>{if(!joined&&RM&&!HOST){err="لا توجد غرفة بهذا الرمز";leave();scr="lobby";render()}},4000)
}
function act(a){const k=a.type+(a.target||"");if(k===lastK&&Date.now()-lastT<700)return;lastK=k;lastT=Date.now();pick=null;wsave=false;if(HOST){if(!dispatch(a))return;render();loop()}else if(RM)RM.emit("act",a)}

/* ───── views ───── */
const line=(v,e)=>{switch(e.kind){
  case"dawn":return e.peaceful?"طلع الفجر وعاشت القرية ليلة هادئة.":"طلع الفجر على خبر مؤلم…";
  case"death":return`${nm(e.id)} (${ROLE[e.role]}) ${{night:"قُتل في الليل",execution:"أُعدم بقرار القرية",hunter:"سقط برصاصة الصياد",left:"انسحب"}[e.reason]}.`;
  case"revote":return`تعادلت الأصوات: إعادة التصويت بين ${e.candidates.map(nm).join(" و")}.`;
  case"no_execution":return"لا إعدام اليوم.";case"hunter_skipped":return"الصياد لم يطلق رصاصته.";
  case"game_over":return`انتهت اللعبة: فاز ${e.winner==="wolves"?"الذئاب":"القرويون"}.`;default:return""}};
const grid=(ids,sel,a)=>`<div class="grid">${ids.map(id=>`<button class="t" data-a="${a}" data-t="${id}" aria-pressed="${sel===id}">${nm(id)}</button>`).join("")}</div>`;
const ok=(l,x="")=>`<button class="btn go" data-a="confirm" ${pick?"":"disabled"} ${x}>${l}</button>`;
function home(){
  const e=err?`<p class="mute sm" style="color:var(--blood)">${esc(err)}</p>`:"";
  if(scr==="login")return`<section class="hero"><div><h1>Lunaris</h1><p>اجلسوا حول النار… أحدكم ذئب.</p></div>
<div class="card"><label for="n">اسمك</label><input id="n" type="text" maxlength="14" value="${esc(myName)}" placeholder="مثال: ليلى" autocomplete="off">${avRow()}<button class="btn go" data-a="login">دخول</button><button class="link" data-a="help">شرح الأدوار والقواعد</button><p class="mute sm" style="margin:8px 0 0;text-align:center">${stats()}</p></div></section>`;
  if(scr==="lobby"){const st=sv(),lv=Math.floor((st.p||0)/3)+1;return`<section class="hero lob"><div class="hud"><span class="pav">${myAv}</span><div class="hn"><b>${esc(myName)}</b><small>⭐ المستوى ${lv}</small></div><span class="chip">🎮 ${st.p||0}</span><span class="chip">🏆 ${st.w||0}</span></div>
<div class="logo"><i class="mn"></i><h1>Lunaris</h1><p>اجلسوا حول النار… أحدكم ذئب</p></div>${e}
<div class="cta"><button class="btn go play" data-a="rooms">⚔ العب الآن</button><div class="row join"><input id="k" maxlength="4" autocomplete="off" placeholder="رمز الغرفة" style="direction:ltr;text-transform:uppercase;text-align:center"><button class="btn" data-a="join">انضم</button></div></div>
<nav class="dock"><button data-a="mk"><i>🏕</i>غرفة</button><button data-a="prof"><i>🛡</i>ملفي</button><button data-a="hist"><i>📖</i>السجل</button><button data-a="solo"><i>🐺</i>تدرّب</button><button data-a="help"><i>❓</i>القواعد</button></nav></section>`}
  if(scr==="rooms")return`<section class="hero"><div><h1>اختيار غرفة</h1></div><div class="card">${e}${rooms.length?`<ul class="pl">${rooms.map(r=>{const c=String(r.c||"").replace(/[^a-z0-9]/g,"").slice(0,4),f=(+r.n)>=(+r.cap);return`<li><b>${esc(String(r.h||"").slice(0,14))} · ${Number(r.n)||0}/${Number(r.cap)||0}</b>${f?'<span class="tag">ممتلئة</span>':`<button class="btn" style="width:auto;margin:0;min-height:44px" data-a="jr" data-t="${c}">انضم</button>`}</li>`}).join("")}</ul>`:'<p class="mute">لا توجد غرف عامة الآن. أنشئ غرفتك أو انضم برمز.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`;
  if(scr==="prof"){let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
    const p=s.p||0,w=s.w||0;
    return`<section class="hero"><div><h1>${myAv} ${esc(myName)}</h1></div><div class="card">${e}<label for="pn">الاسم</label><input id="pn" maxlength="14" value="${esc(myName)}" autocomplete="off">${avRow()}<button class="btn go" data-a="psave">حفظ</button>
<h3 style="margin-top:14px">إحصائياتك (على هذا الجهاز)</h3><ul class="pl"><li><b>المباريات</b><span class="tag">${p}</span></li><li><b>الانتصارات</b><span class="tag g">${w}</span></li><li><b>نسبة الفوز</b><span class="tag">${p?Math.round(w*100/p)+"٪":"—"}</span></li></ul>
<h3 style="margin-top:12px">آخر المباريات</h3>${h.length?`<ul class="pl">${h.slice(0,8).map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute sm">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`}
  if(scr==="hist"){let h=[];try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]")}catch{}
    return`<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${h.length?`<ul class="pl">${h.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`}
  if(scr==="create"){const o=(arr,cur,f)=>arr.map(x=>`<option value="${x}"${x==cur?" selected":""}>${f?f(x):x}</option>`).join("");
    return`<section class="hero"><div><h1>إعدادات الغرفة</h1></div><div class="card">${e}
<label for="cn">عدد اللاعبين (٦ إلى ١٨)</label><select id="cn">${o([6,7,8,9,10,11,12,13,14,15,16,17,18],cfg.n)}</select>
<label for="cd">مدة النقاش</label><select id="cd">${o([60,120,180],cfg.d,x=>x+" ثانية")}</select>
<label for="cv">مدة التصويت</label><select id="cv">${o([30,45,60],cfg.v,x=>x+" ثانية")}</select>
<label for="cp">نوع التصويت</label><select id="cp">${o([0,1],cfg.pv,x=>x?"علني":"سري")}</select>
<label for="cr">عند خروج لاعب</label><select id="cr">${o([1,0],cfg.rr,x=>x?"تُكشف هويته":"تبقى هويته مخفية")}</select>
<label for="cf">إكمال النقص بالبوتات</label><select id="cf">${o([1,0],cfg.fill,x=>x?"نعم":"لا، لاعبون حقيقيون فقط")}</select>
<label for="cb">ظهور الغرفة</label><select id="cb">${o([0,1],cfg.pub,x=>x?"عامة (تظهر في اختيار غرفة)":"خاصة (بالرمز فقط)")}</select>
<button class="btn go" data-a="mk2">إنشاء الغرفة</button><button class="link" data-a="back">رجوع</button></div></section>`}
  const n=ROST.length,tot=cfg.fill?Math.max(cfg.n,n):n,okk=tot>=6&&tot<=18;
  return`<section class="hero"><div><h1>غرفة الانتظار</h1>${RM?`<p>رمز الغرفة: <b style="letter-spacing:4px;direction:ltr;display:inline-block">${esc(code.toUpperCase())}</b></p>`:"<p>تدرّب ضد البوتات</p>"}</div>
<div class="card">${e}<h3>اللاعبون (${n})</h3><ul class="pl">${ROST.map((r,i)=>`<li><b>${r.a||"🐺"} ${esc(r.name)}</b><span class="tag ${i?"":"g"}">${i?(r.id===ME?"أنت · جاهز":"🟢 متصل · جاهز"):"👑 المضيف"}</span></li>`).join("")}</ul>
<p class="mute sm">النقاش ${cfg.d} ث · التصويت ${cfg.v} ث · ${cfg.pv?"علني":"سري"} · ${cfg.rr?"تُكشف هوية الخارج":"هوية الخارج مخفية"}${cfg.fill?" · يكمّل البوتات حتى "+tot:""}</p>
${HOST?`<button class="btn go" data-a="go" ${okk?"":"disabled"}>ابدأ المباراة</button>${okk?"":'<p class="mute sm">يلزم ٦ لاعبين على الأقل (أو فعّل البوتات).</p>'}`:'<p class="mute">بانتظار المضيف ليبدأ المباراة…</p>'}${RM?'<div class="row"><button class="btn" data-a="copy">نسخ الرمز</button><button class="btn" data-a="share">مشاركة</button></div>':""}<button class="link" data-a="exit">خروج</button></div></section>`}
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
const wchatH=()=>RM?`<div class="card"><h3>همس الذئاب 🐺</h3>${cbox(wc,"wf","تشاوروا سراً…")}</div>`:"";
const dchatH=v=>RM&&!v.me.alive&&v.phase!=="GAME_OVER"?`<div class="card"><h3>دردشة الأموات</h3><p class="mute sm">لا يراها الأحياء.</p>${cbox(dc,"df","اكتب للأموات…")}</div>`:"";
const fire='<div class="fire" aria-hidden="true"><i class="glow"></i><i class="lg a"></i><i class="lg b"></i><i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i></div>';
function seatMode(v){const p=v.prompt;if(!p)return null;
  if(v.phase==="NIGHT"){if(p.done)return null;
    if(p.kind==="guard"||p.kind==="seer")return{a:"pick",targets:p.targets,sel:pick};
    if(p.kind==="wolves"&&!G.wolfVotes[ME])return{a:"wolf",targets:p.targets,sel:null};
    if(p.kind==="witch"&&p.canPoison)return{a:"pick",targets:p.poisonTargets,sel:pick};return null}
  if(p.kind==="vote")return{a:"vote",targets:p.targets,sel:v.myVote};
  if(p.kind==="hunter")return{a:"pick",targets:p.targets,sel:pick};return null}
function ring(v){const n=v.players.length,mode=seatMode(v),mi=v.players.findIndex(p=>p.id===ME);
  const seats=v.players.map((p,i)=>{const a=(90+((i-mi+n)%n)*360/n)*Math.PI/180,x=50+39*Math.cos(a),y=50+39*Math.sin(a),can=!!mode&&mode.targets.includes(p.id);
    return`<div class="seat${p.alive?"":" d"}${p.id===ME?" me":""}${say===p.id?" say":""}${fresh.includes(p.id)?" fresh":""}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${n>12?14:n>9?17:19}%"><button class="stump${can?" can":""}" ${can?`data-a="${mode.a}" data-t="${p.id}"`:'disabled tabindex="-1"'} aria-pressed="${!!mode&&mode.sel===p.id}" aria-label="${esc(p.name)}${p.alive?"":" (ميت)"}"><span class="pp">${p.alive?esc(p.name[0]):"✕"}</span></button><span class="nm">${esc(p.name)}${p.id===ME?" (أنت)":""}</span>${p.role?`<span class="rt${p.role==="wolf"?" w":""}">${ROLE[p.role]}</span>`:""}</div>`}).join("");
  return`<div class="ring" role="group" aria-label="حلقة القرية حول النار">${fire}${seats}</div>`}
function hintOf(v){const p=v.prompt,ph=v.phase,me=v.me,N=pendN(),w=n=>n>0?` · بانتظار ${n}`:"";
  if(ph==="GAME_OVER")return"انتهت المباراة";
  if(!me.alive&&ph!=="HUNTER_SHOT")return"خرجتَ من اللعبة… تابع بصمت"+(RM?" أو تحدّث مع الأموات":"");
  if(pick&&p&&!p.done&&["NIGHT","HUNTER_SHOT"].includes(ph))return"اخترتَ "+nm(pick)+" · اضغط تأكيد";
  if(ph==="NIGHT"){if(!p||p.kind==="sleep")return"القرية نائمة… أغمض عينيك";if(p.done||(p.kind==="wolves"&&G.wolfVotes[ME]))return"تم اختيارك"+w(N);return{guard:"اختر من تحميه الليلة",seer:"اختر من تكشف فريقه",wolves:"اختر ضحية الذئاب",witch:"قرار الساحرة"}[p.kind]||""}
  if(ph==="DAWN")return"طلع الفجر…";
  if(ph==="DISCUSSION")return"ناقش واتهم ودافع، ثم صوّتوا";
  if(ph==="VOTE"||ph==="REVOTE")return p&&p.kind==="vote"&&!p.done&&!v.myVote?"صوّت لمن تشك فيه":v.myVote?"صوّتَّ ضد "+nm(v.myVote)+" · اضغط عليه للتراجع"+w(N):"تم تصويتك"+w(N);
  if(ph==="HUNTER_SHOT")return p&&p.kind==="hunter"?"أطلق رصاصتك الأخيرة":"الصياد يختار هدفه…";return""}
function game(){const v=pr(),me=v.me,ph=v.phase;let b="";
  if(ph==="GAME_OVER")b=`<div class="card dawn"><div class="moon">${v.winner==="village"?"🏆":"🐺"}</div><h1>فاز ${v.winner==="wolves"?"الذئاب":"القرويون"}!</h1><p style="font-weight:800;color:var(--ember-hi)">${(v.me.role==="wolf")===(v.winner==="wolves")?"فزتَ 🎉":"خسرتَ هذه الجولة"} · دورك: ${ROLE[v.me.role]}</p><ul class="pl" style="margin-top:10px">${v.players.map(p=>`<li><b>${esc(p.name)}</b><span class="tag ${p.role==="wolf"?"w":""}">${ROLE[p.role]}</span></li>`).join("")}</ul><details open style="margin-top:10px"><summary>كيف سارت الليالي</summary><ul class="log">${v.log.map(e=>line(v,e)).filter(Boolean).map(l=>`<li>${l}</li>`).join("")}</ul></details><button class="btn go" data-a="again">العب مجدداً</button></div>`;
  else if(ph==="NIGHT")b=nightH(v);else if(ph==="DAWN")b=dawnH(v);
  else if(ph==="DISCUSSION")b=``+chatH(v.me.alive)+`<button class="btn go" data-a="tovote">ابدأ التصويت</button>`;
  else if(ph==="VOTE"||ph==="REVOTE"){const p=v.prompt;b=p&&p.kind==="vote"?`<div class="card"><h2>${ph==="REVOTE"?"إعادة التصويت بين المتعادلين":"صوّت لمن تشك فيه"}</h2><p class="mute sm">اضغط على جذع من تشك فيه، ومرة ثانية للتراجع.</p><button class="btn" data-a="abstain">امتناع</button></div>`:`<div class="card"><h2>القرية تصوّت…</h2></div>`}
  else if(ph==="HUNTER_SHOT"){const p=v.prompt;b=p&&p.kind==="hunter"?`<div class="card"><h2>أطلق رصاصتك الأخيرة</h2><p class="mute sm">اضغط على جذع هدفك.</p>${ok("أطلق")}</div>`:`<div class="card sleep"><h2>الصياد يختار هدفه الأخير…</h2></div>`}
  const sc=v.seerChecks&&v.seerChecks.length?`<div class="card"><h3>ما كشفتَه</h3><ul class="log">${v.seerChecks.map(c=>`<li>الليلة ${c.night}: ${nm(c.target)} ← ${c.team==="wolves"?"ذئب":"قروي"}</li>`).join("")}</ul></div>`:"";
  const ls=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(n=>"تصويت: "+n)];
  const hint=hintOf(v),tabs=`<button class="tb" data-a="sh" data-t="log">📜 السجل${voteNote&&voteNote.length?" •":""}</button>`+(ph!=="DISCUSSION"&&chat.length?`<button class="tb" data-a="sh" data-t="chat">💬 النقاش</button>`:"")+(sc?`<button class="tb" data-a="sh" data-t="seer">✧ كشفتَه</button>`:"")+`<button class="tb" data-a="help">؟ القواعد</button>`;
  const vnH=voteNote&&voteNote.length?`<div class="card"><h3>نتيجة التصويت</h3><ul class="log">${voteNote.map(r=>`<li>${r}</li>`).join("")}</ul></div>`:"";
  const body=sheet==="chat"?chatH(false):sheet==="seer"?sc:vnH+`<div class="card"><h3>سجل الأحداث (${ls.length})</h3><ul class="log">${ls.map(l=>`<li>${l}</li>`).join("")||'<li class="mute">لا أحداث بعد.</li>'}</ul></div>`;
  const shH=sheet?`<div class="bk" data-a="shx"></div><div class="sheet"><button class="link" data-a="shx" style="width:100%">إغلاق ✕</button>${body}</div>`:"";
  return`<div class="gs"><div class="card" style="flex:none"><div class="bar"><strong>${{NIGHT:"الليلة "+v.night+" 🌙",DAWN:"الفجر 🌅",DISCUSSION:"النهار "+v.night+" ☀️",VOTE:"التصويت",REVOTE:"إعادة التصويت",HUNTER_SHOT:"رصاصة الصياد",GAME_OVER:"انتهت اللعبة"}[ph]}</strong><span id="tm" class="tag"></span><span class="tag ${me.role==="wolf"?"w":"g"}">${ROLE[me.role]}${me.alive?"":" · ميت"}</span></div></div><div class="hint">${hint}</div>${ph==="GAME_OVER"?"":`<div class="mid">${ring(v)}</div>`}<div class="act${ph==="GAME_OVER"?" full":""}">${b}${dchatH(v)}</div><div class="tabs">${tabs}</div></div>${shH}`}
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
  else if(help){ov.hidden=false;ov.innerHTML=`<div class="card" style="width:min(440px,100%)"><h2>الأدوار والقواعد</h2>${Object.keys(ROLE).map(r=>`<details><summary>${ROLE[r]}</summary><p class="mute">${DESC[r]}</p></details>`).join("")}<p class="mute sm">الليل: حارس ← عرّافة ← ذئاب ← ساحرة، ثم فجر ونقاش وتصويت. عند تعادل الأصوات تُعاد الجولة بين المتعادلين، فإن تعادلوا ثانية لا إعدام. يفوز القرويون بموت كل الذئاب، والذئاب بتساوي العدد.</p><button class="btn go" data-a="hclose">فهمت</button></div>`}
  else{ov.hidden=true;ov.innerHTML=""}
}
document.addEventListener("click",e=>{
  const el=e.target.closest("[data-a]");if(!el)return;const a=el.dataset.a,t=el.dataset.t;if(["pick","vote","wolf","confirm","witch","abstain"].includes(a))sfx.tap();
  switch(a){
    case"login":{const x=clean($("#n").value);if(!x){err="اكتب اسمك أولاً";render();break}myName=x;err="";try{localStorage.setItem("lg_name",x)}catch{}scr="lobby";render();break}
    case"rename":scr="login";err="";render();break;
    case"rooms":initLB();break;
    case"jr":if(t)connect(t,false);break;
    case"prof":err="";scr="prof";render();break;
    case"av":{const q=$("#n")||$("#pn"),tv=q?q.value:null;myAv=AV[+t]||myAv;try{localStorage.setItem("lg_av",myAv)}catch{}render();const z=$("#n")||$("#pn");if(z&&tv!=null)z.value=tv;break}
    case"psave":{const x=clean($("#pn").value);if(x){myName=x;try{localStorage.setItem("lg_name",x)}catch{}err="تم الحفظ"}else err="اكتب اسماً";render();break}
    case"copy":try{navigator.clipboard.writeText(code.toUpperCase());err="تم نسخ الرمز"}catch{err="الرمز: "+code.toUpperCase()}render();break;
    case"share":{const tx="انضم إلى غرفتي في Lunaris برمز "+code.toUpperCase();try{navigator.share?navigator.share({title:"Lunaris",text:tx}):navigator.clipboard.writeText(tx)}catch{}break}
    case"hist":scr="hist";render();break;
    case"back":scr="lobby";err="";render();break;
    case"mk":err="";scr="create";render();break;
    case"mk2":{cfg={n:+$("#cn").value,d:+$("#cd").value,v:+$("#cv").value,pv:+$("#cp").value,rr:+$("#cr").value,fill:+$("#cf").value,pub:+$("#cb").value};const al="abcdefghjkmnpqrstuvwxyz23456789";let c="";for(let i=0;i<4;i++)c+=al[Math.floor(Math.random()*al.length)];err="";connect(c,true);break}
    case"join":{const c=($("#k").value||"").trim().toLowerCase();if(!/^[a-z0-9]{4}$/.test(c)){err="الرمز من ٤ أحرف أو أرقام";render();break}err="";connect(c,false);break}
    case"solo":HOST=true;RM=null;ME="me";ROST=[{id:ME,name:myName}];cfg={n:8,d:120,v:45,pv:0,rr:1,fill:1};scr="wait";err="";render();break;
    case"exit":leave();G=null;scr="lobby";err="";render();break;
    case"go":{if(!HOST)break;const hs=ROST.map(r=>({id:r.id,name:r.name})),tot=cfg.fill?Math.max(cfg.n,hs.length):hs.length;if(tot<6||tot>18)break;
      const used=new Set(hs.map(p=>p.name)),bn=NAMES.filter(x=>!used.has(x)).sort(()=>Math.random()-.5),ps=[...hs];for(let i=0;ps.length<tot;i++)ps.push({id:"bot_"+i,name:bn[i]});
      G=createGame({players:ps,now:Date.now()+7000,rng:Math.random,settings:{discussionMs:cfg.d*1000,voteMs:cfg.v*1000,publicVotes:!!cfg.pv,revealRoles:!!cfg.rr}});
      rs();scr="game";reveal=true;adv();bc();render();setTimeout(loop,500);break}
    case"sh":sheet=sheet===t?"":t;render();break;case"shx":sheet="";render();break;
    case"flip":el.classList.add("open");$("#rok").hidden=false;break;
    case"rok":reveal=false;render();loop();break;
    case"snd":mute=!mute;try{localStorage.setItem("lg_mute",mute?"1":"0")}catch{}syncSnd();break;
    case"help":help=true;render();break;case"hclose":help=false;render();break;
    case"again":G=null;if(HOST)bl(true);scr=RM?"wait":"lobby";render();break;
    case"pick":pick=pick===t?null:t;render();break;
    case"confirm":{const k=pr().prompt.kind,ty={guard:"GUARD",seer:"SEER",hunter:"HUNTER_SHOOT"}[k];if(pick&&ty)act({type:ty,actor:ME,target:pick});break}
    case"pass":act({type:pr().prompt.kind==="guard"?"GUARD":"SEER",actor:ME,target:null});break;
    case"wolf":act({type:"WOLF_VOTE",actor:ME,target:t});break;
    case"wsave":wsave=!wsave;render();break;
    case"witch":act({type:"WITCH",actor:ME,save:wsave,poison:pick});break;
    case"vote":act({type:"VOTE",actor:ME,target:pr().myVote===t?null:t});break;
    case"abstain":act({type:"VOTE",actor:ME,target:null});break;
    case"tovote":say=null;if(HOST)skip.add(ME);else if(RM)RM.emit("act",{type:"SKIP"});break;
  }
});
document.addEventListener("submit",e=>{const id=e.target.id;if(id==="wf"||id==="df"){e.preventDefault();const i=e.target.querySelector("input"),x=i.value.trim();if(!x||!RM)return;(id==="wf"?wc:dc).push({n:myName,t:x});RM.emit(id==="wf"?"wchat":"dchat",{n:myName,t:x});i.value="";render();return}
if(e.target.id!=="f")return;e.preventDefault();const i=e.target.querySelector("input"),x=i.value.trim();if(!x||!G)return;
  post(myName,x);if(HOST)hear(x,myName);i.value="";render()});
function syncSnd(){const b=$("#snd");if(b){b.textContent=mute?"🔇":"🔊";b.setAttribute("aria-label",mute?"تشغيل الصوت":"كتم الصوت")}}
/* ===== Lunaris UI layer (engine untouched) ===== */
const sv=()=>{try{return JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{return{}}};
function plate(){const s=sv();return`<div class="plate"><span class="pav">${myAv}</span><div><b>${esc(myName)}</b><small>🎮 ${s.p||0} مباراة · 🏆 ${s.w||0} انتصار</small></div></div>`}
function avOf(id){const r=ROST.find(x=>x.id===id);if(r&&r.a)return r.a;if(id===ME)return myAv;let h=0;for(const c of String(id))h=(h*31+c.charCodeAt(0))>>>0;return AV[h%AV.length]}
const RI={wolf:"🐺",villager:"🧑‍🌾",seer:"🔮",witch:"🧪",hunter:"🏹",guard:"🛡"};
function ring(v){const n=v.players.length,mode=seatMode(v),mi=v.players.findIndex(p=>p.id===ME),R=37,sp=2*Math.PI*R/n,d=Math.min(16,sp*.8),nw=Math.min(26,sp*1.1),fs=n>12?.56:n>9?.64:.74;
  const vc={};if(v.votes)for(const t of Object.values(v.votes))vc[t]=(vc[t]||0)+1;
  const fx='<i class="fog"></i><i class="stones"></i>'+[-30,-12,8,26,40,-20].map((x,i)=>`<i class="sk" style="--x:${x}px;--dl:${(i*.45).toFixed(2)}s"></i>`).join("")+[-14,0,12].map((x,i)=>`<i class="sm" style="--x:${x}px;--dl:${i*1.6}s"></i>`).join("");
  const seats=v.players.map((p,i)=>{const a=(90+((i-mi+n)%n)*360/n)*Math.PI/180,x=50+R*Math.cos(a),y=50+R*Math.sin(a),can=!!mode&&mode.targets.includes(p.id);
    return`<div class="seat${p.alive?"":" d"}${p.id===ME?" me":""}${say===p.id?" say":""}${fresh.includes(p.id)?" fresh":""}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${d.toFixed(1)}%;--d:${d.toFixed(1)};--nw:${nw.toFixed(1)};--fs:${fs}rem"><button class="stump${can?" can":""}" ${can?`data-a="${mode.a}" data-t="${p.id}"`:'disabled tabindex="-1"'} aria-pressed="${!!mode&&mode.sel===p.id}" aria-label="${esc(p.name)}${p.alive?"":" (ميت)"}"><span class="pp">${p.alive?avOf(p.id):"💀"}</span></button><span class="nm">${esc(p.name)}</span>${p.role?`<span class="rt${p.role==="wolf"?" w":""}" title="${ROLE[p.role]}">${RI[p.role]}</span>`:""}${vc[p.id]?`<span class="vc">${vc[p.id]}</span>`:""}</div>`}).join("");
  return`<div class="ring" role="group" aria-label="حلقة القرية حول النار">${fx}${fire}${seats}</div>`}
const __game=game;game=function(){let h=__game();if(G&&pr().phase==="GAME_OVER"){const v=pr(),ls=[...v.log.map(e=>line(v,e)).filter(Boolean),...notes.map(x=>"تصويت: "+x)];h=h.replace('<div class="act full">','<div class="act full"><details class="card"><summary>📜 ملخص الليالي والتصويت</summary><ul class="log" style="max-height:30dvh">'+ls.map(l=>`<li>${l}</li>`).join("")+'</ul></details>')}return h};
const __render=render;let lk="";render=function(){__render();const k=G?"game":scr;document.body.dataset.scr=k;document.body.dataset.ph=G?pr().phase:"";if(k!==lk){lk=k;app.classList.remove("enter");void app.offsetWidth;app.classList.add("enter")}};

syncSnd();setInterval(()=>{const e=$("#tm");if(e){const s=G&&G.deadline?Math.max(0,Math.ceil((G.deadline-Date.now())/1000)):-1;e.textContent=s>=0?s+" ث":"";e.style.background=s>=0&&s<=10?"#9a2f2f":"";e.style.color=s>=0&&s<=10?"#fff":""}},500);setInterval(()=>{if(HOST&&G)bc()},3000);render();
})();
