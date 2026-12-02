import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import "../_shared/engine.js";

const { createGame, applyAction, viewFor } = (globalThis as any).LunarisEngine;
const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const corsHeaders = { "access-control-allow-origin":"*", "access-control-allow-headers":"authorization, x-client-info, apikey, content-type", "access-control-allow-methods":"POST, OPTIONS", "content-type":"application/json", "cache-control":"no-store" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders });
const obj = (v: unknown): Record<string, any> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, any> : {};
const cleanName = (v: unknown) => String(v ?? "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 14) || "لاعب";
const shortCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");
const dbCode = (s: string) => s + "-LUN";
const allowed = new Set(["create","join","leave","settings","start","action","chat","list","heartbeat","resume","skip"]);
const BOT_NAMES = ["ليلى","عمر","سلمى","يوسف","نور","خالد","هدى","زياد","مريم","كريم","رنا","طارق","جود","ماجد","دانة","فارس","ريم","بدر"];
const secureRandom = () => { const value = new Uint32Array(1); crypto.getRandomValues(value); return value[0] / 4294967296; };
const choose = <T>(items:T[]):T|null => items.length ? items[Math.floor(Math.random()*items.length)] : null;
async function currentUser(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : data.user;
}
async function loadRooms() {
  const { data, error } = await admin.from("room_snapshots").select("code,payload,version").limit(200);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ code: r.code, version: Number(r.version || 0), room: r.payload }));
}
async function save(room: any, version: number, event = "state_changed") {
  const { data, error } = await admin.rpc("commit_room_snapshot", {
    p_code: room.code, p_owner_id: room.hostId, p_expected_version: version,
    p_payload: room, p_event_type: event, p_public_payload: { status: room.status, shortCode: room.shortCode }
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row?.committed === true ? Number(row.version) : null;
}
function privateState(room: any, userId: string) {
  const view = room.game ? viewFor(room.game, userId) : null;
  const messages = room.chat || [];
  return {
    room: { code: room.shortCode, status: room.status, hostId: room.hostId, members: room.members.filter((x: any) => !x.left), settings: room.settings },
    view,
    chat: messages.filter((m: any) => m.channel === "public").slice(-30),
    wolfChat: view?.me?.role === "wolf" && view.me.alive ? messages.filter((m: any) => m.channel === "wolves").slice(-30) : [],
    skipVotes: room.skipVotes || [],
    deadChat: view?.me && !view.me.alive ? messages.filter((m: any) => m.channel === "dead").slice(-30) : []
  };
}
async function publish(room: any) {
  if (!room) return;
  await Promise.all((room.members || []).filter((m: any) => !m.left).map(async (m: any) => {
    const channel = admin.channel("user:" + m.id, { config: { private: true } });
    try {
      await channel.send({ type: "broadcast", event: "lunaris-state", payload: privateState(room, m.id) });
    } finally { await admin.removeChannel(channel); }
  }));
}
async function publishEmpty(userId: string) {
  const channel = admin.channel("user:" + userId, { config: { private: true } });
  try { await channel.send({ type: "broadcast", event: "lunaris-state", payload: { room: null, view: null, chat: [] } }); }
  finally { await admin.removeChannel(channel); }
}
async function presence(userId: string, code: string | null) {
  if (!code) { await admin.from("room_presence").delete().eq("user_id", userId); return; }
  const { error } = await admin.from("room_presence").upsert({ user_id: userId, room_code: code, expires_at: new Date(Date.now()+45_000).toISOString(), updated_at: new Date().toISOString() });
  if (error) throw error;
}
async function findRoom(userId: string, rooms: any[]) {
  return rooms.find(x => x.room?.members?.some((m: any) => m.id === userId && !m.left)) || null;
}
function runBots(game: any, now: number) {
  const alive = game.players.filter((p:any)=>p.alive);
  const bots = alive.filter((p:any)=>String(p.id).startsWith("bot_"));
  const act = (action:any) => { const result=applyAction(game,action,now); if(result.ok) game=result.state; };
  for (const bot of bots) {
    if (game.phase==="NIGHT_GUARD" && bot.role==="guard" && !game.done.includes(bot.id)) {
      const targets=alive.filter((p:any)=>p.id!==game.guard.last).map((p:any)=>p.id);
      act({type:"GUARD",actor:bot.id,target:choose(targets)});
    } else if (game.phase==="NIGHT_SEER" && bot.role==="seer" && !game.done.includes(bot.id)) {
      act({type:"SEER",actor:bot.id,target:choose(alive.filter((p:any)=>p.id!==bot.id).map((p:any)=>p.id))});
    } else if (game.phase==="NIGHT_WOLVES" && bot.role==="wolf" && !game.wolfVotes[bot.id]) {
      act({type:"WOLF_VOTE",actor:bot.id,target:choose(alive.filter((p:any)=>p.role!=="wolf").map((p:any)=>p.id))});
    } else if (game.phase==="NIGHT_WITCH" && bot.role==="witch" && !game.done.includes(bot.id)) {
      const save=!!game.wolfTarget && !game.witch.saveUsed && Math.random()<0.65;
      const poison=!game.witch.poisonUsed && game.night>=3 && Math.random()<0.12
        ? choose(alive.filter((p:any)=>p.id!==bot.id).map((p:any)=>p.id)) : null;
      act({type:"WITCH",actor:bot.id,save,poison});
    } else if ((game.phase==="VOTE" || game.phase==="REVOTE") && !game.done.includes(bot.id)) {
      const pool=alive.filter((p:any)=>p.id!==bot.id && (game.phase!=="REVOTE" || game.tied.includes(p.id))).map((p:any)=>p.id);
      act({type:"VOTE",actor:bot.id,target:choose(pool)});
    } else if (game.phase==="HUNTER_SHOT" && game.hunterQueue[0]===bot.id) {
      act({type:"HUNTER_SHOOT",actor:bot.id,target:choose(alive.filter((p:any)=>p.id!==bot.id).map((p:any)=>p.id))});
    }
  }
  if (game.phase==="HUNTER_SHOT") {
    const hunterId=game.hunterQueue[0];
    if (typeof hunterId==="string" && hunterId.startsWith("bot_")) {
      const target=choose(game.players.filter((p:any)=>p.alive && p.id!==hunterId).map((p:any)=>p.id));
      if(target) { const result=applyAction(game,{type:"HUNTER_SHOOT",actor:hunterId,target},now); if(result.ok)game=result.state; }
    }
  }
  return game;
}
function advance(room: any, now: number) {
  if (!room.game) return false;
  const before = JSON.stringify(room.game);
  const initialPhase = room.game.phase;
  room.game = runBots(room.game,now);
  for (let i=0; i<20 && room.game.deadline !== null && room.game.deadline <= now; i++) {
    const result = applyAction(room.game, { type: "TIMEOUT", actor: room.hostId }, now);
    if (!result.ok) break;
    room.game = result.state;
    room.game = runBots(room.game,now);
  }
  if (initialPhase === "DISCUSSION" && room.game.phase !== "DISCUSSION") room.skipVotes = [];
  if (room.game.phase === "GAME_OVER") room.status = "FINISHED";
  return before !== JSON.stringify(room.game);
}
async function sendState(userId: string, room: any | null) {
  if (!room) return publishEmpty(userId);
  const member = room.members.find((m: any) => m.id === userId && !m.left);
  if (!member) return publishEmpty(userId);
  const channel = admin.channel("user:" + userId, { config: { private: true } });
  try { await channel.send({ type:"broadcast", event:"lunaris-state", payload:privateState(room,userId) }); }
  finally { await admin.removeChannel(channel); }
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ok:false,error:"method_not_allowed"},405);
  const user = await currentUser(req);
  if (!user) return json({ok:false,error:"unauthorized"},401);
  const body = obj(await req.json().catch(()=>({})));
  const event = String(body.event || "");
  const payload = obj(body.payload);
  if (!allowed.has(event)) return json({ok:false,error:"bad_request"},400);
  if (JSON.stringify(payload).length > 16000) return json({ok:false,error:"payload_too_large"},413);
  try {
    const { data: allowedRequest, error: limitError } = await admin.rpc("consume_room_command_limit", {
      p_user_id: user.id, p_limit: 80, p_window_ms: 10_000, p_bucket: "lunaris_edge"
    });
    if (limitError) throw limitError;
    if (allowedRequest !== true) return json({ok:false,error:"rate_limited"},429);
    const rooms = await loadRooms();
    let found = await findRoom(user.id, rooms);
    if (event === "list") {
      const active = rooms.filter(x => x.room?.status === "LOBBY" && x.room?.settings?.public);
      const online = new Set<string>();
      const { data: p } = await admin.from("room_presence").select("user_id,room_code").gt("expires_at",new Date().toISOString());
      for (const row of p || []) online.add(row.room_code+":"+row.user_id);
      return json({ok:true,rooms:active.map(x=>x.room).filter((r:any)=>(r.members||[]).some((m:any)=>!m.left && online.has(r.code+":"+m.id))).map((r:any)=>({
        code:r.shortCode,hostName:r.members.find((m:any)=>m.id===r.hostId)?.name||"مضيف",playerCount:r.members.filter((m:any)=>!m.left).length,maxPlayers:18
      }))});
    }
    if (event === "heartbeat") {
      if (found) {
        await presence(user.id, found.code);
        const changed = advance(found.room,Date.now());
        if (changed) {
          const v=await save(found.room,found.version,"phase_timeout");
          if(v===null)return json({ok:false,error:"conflict"},409);
          await publish(found.room);
        } else await sendState(user.id, found.room);
      }
      return json({ok:true});
    }
    if (event === "resume") {
      if (!found) return json({ok:false,error:"not_in_room"},404);
      await presence(user.id,found.code);
      if (advance(found.room,Date.now())) {
        const v=await save(found.room,found.version,"phase_timeout");
        if(v===null)return json({ok:false,error:"conflict"},409);
        await publish(found.room);
      } else await sendState(user.id,found.room);
      return json({ok:true,code:found.room.shortCode});
    }

    if (event === "create") {
      if (found) return json({ok:false,error:"already_in_room"},409);
      const visible = shortCode(), code = dbCode(visible);
      const room = { code, shortCode:visible, status:"LOBBY", hostId:user.id,
        members:[{id:user.id,name:cleanName(payload.name),avatar:String(payload.avatar||"🐺").slice(0,8),left:false}],
        settings:{discussionSec:Math.max(30,Math.min(300,Number(payload.discussionSec)||120)),voteSec:Math.max(15,Math.min(120,Number(payload.voteSec)||45)),publicVotes:payload.publicVotes===true,revealRoles:payload.revealRoles!==false,public:payload.public===true,fillBots:payload.fillBots===true,playerCount:Math.max(6,Math.min(18,Number(payload.playerCount)||8))},
        game:null,chat:[],skipVotes:[],createdAt:new Date().toISOString() };
      const v=await save(room,0,"room_created");
      if(v===null)return json({ok:false,error:"code_collision"},409);
      await presence(user.id,code); await publish(room); return json({ok:true,code:visible,host:true});
    }
    if (event === "join") {
      if (found) return json({ok:false,error:"already_in_room"},409);
      const visible=String(payload.code||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4);
      const target=rooms.find(x=>x.room?.shortCode===visible && x.room.status==="LOBBY");
      if(!target)return json({ok:false,error:"room_not_found"},404);
      const room=target.room;
      if(room.members.filter((m:any)=>!m.left).length>=18)return json({ok:false,error:"room_full"},409);
      room.members.push({id:user.id,name:cleanName(payload.name),avatar:String(payload.avatar||"🐺").slice(0,8),left:false});
      const v=await save(room,target.version,"player_joined"); if(v===null)return json({ok:false,error:"conflict"},409);
      await presence(user.id,room.code); await publish(room); return json({ok:true,code:visible,host:false});
    }
    if (!found) return json({ok:false,error:"not_in_room"},404);
    const room=found.room; advance(room,Date.now());
    const member=room.members.find((m:any)=>m.id===user.id && !m.left);
    if(!member)return json({ok:false,error:"not_in_room"},404);
    if(event==="settings") {
      if(room.hostId!==user.id || room.status!=="LOBBY")return json({ok:false,error:"not_host"},403);
      room.settings.discussionSec=Math.max(30,Math.min(300,Number(payload.discussionSec)||room.settings.discussionSec));
      room.settings.voteSec=Math.max(15,Math.min(120,Number(payload.voteSec)||room.settings.voteSec));
      room.settings.publicVotes=payload.publicVotes===true;
    } else if(event==="start") {
      if(room.hostId!==user.id || room.status!=="LOBBY")return json({ok:false,error:"not_host"},403);
      const players=room.members.filter((m:any)=>!m.left);
      const desired=room.settings.fillBots?Math.max(room.settings.playerCount||8,players.length):players.length;
      if(desired<6 || desired>18)return json({ok:false,error:"need_6_to_18_players"},400);
      const used=new Set(players.map((m:any)=>m.name));
      const botNames=BOT_NAMES.filter(name=>!used.has(name)).sort(()=>Math.random()-.5);
      const gamePlayers=players.map((m:any)=>({id:m.id,name:m.name}));
      for(let i=0;gamePlayers.length<desired;i++)gamePlayers.push({id:"bot_"+i,name:botNames[i]||("ضيف "+(i+1))});
      room.game=createGame({players:gamePlayers,now:Date.now(),rng:secureRandom,settings:{
        discussionMs:room.settings.discussionSec*1000,voteMs:room.settings.voteSec*1000,
        publicVotes:room.settings.publicVotes,revealRoles:room.settings.revealRoles
      }});
      room.skipVotes=[];
      room.status="PLAYING";
    } else if(event==="action") {
      if(room.status!=="PLAYING" || !room.game)return json({ok:false,error:"game_not_started"},409);
      const a=obj(payload.action); const type=String(a.type||"");
      if(!["GUARD","SEER","WOLF_VOTE","WITCH","VOTE","HUNTER_SHOOT"].includes(type))return json({ok:false,error:"invalid_action"},400);
      const action:any={type,actor:user.id};
      if(type==="WITCH"){action.save=a.save===true;action.poison=typeof a.poison==="string"?a.poison:null;}
      else if(type==="GUARD"||type==="SEER"||type==="WOLF_VOTE"||type==="VOTE"||type==="HUNTER_SHOOT") action.target=typeof a.target==="string"?a.target:null;
      const result=applyAction(room.game,action,Date.now());
      if(!result.ok)return json({ok:false,error:result.error},400);
      room.game=result.state;
      if(room.game.phase==="GAME_OVER")room.status="FINISHED";
    } else if(event==="skip") {
      if(room.status!=="PLAYING" || room.game?.phase!=="DISCUSSION")return json({ok:false,error:"wrong_phase"},409);
      const player=room.game.players.find((p:any)=>p.id===user.id);
      if(!player || !player.alive)return json({ok:false,error:"not_allowed"},403);
      room.skipVotes=[...new Set([...(room.skipVotes||[]),user.id])];
      const eligible=room.members.filter((m:any)=>!m.left && room.game.players.some((p:any)=>p.id===m.id && p.alive)).map((m:any)=>m.id);
      if(eligible.length && eligible.every((id:string)=>room.skipVotes.includes(id))) {
        const result=applyAction(room.game,{type:"TIMEOUT",actor:room.hostId},Math.max(Date.now(),room.game.deadline||Date.now()));
        if(result.ok)room.game=result.state;
        room.skipVotes=[];
      }
    } else if(event==="chat") {
      const text=String(payload.text||"").trim().slice(0,120);
      const channel=payload.channel==="wolves"?"wolves":payload.channel==="dead"?"dead":"public";
      if(!text)return json({ok:false,error:"empty_message"},400);
      const player=room.game?.players?.find((p:any)=>p.id===user.id);
      if(channel==="wolves" && (!player || !player.alive || player.role!=="wolf"))return json({ok:false,error:"not_allowed"},403);
      if(channel==="dead" && (!player || player.alive))return json({ok:false,error:"not_allowed"},403);
      room.chat=[...(room.chat||[]),{id:crypto.randomUUID(),userId:user.id,name:member.name,text,channel,at:Date.now()}].slice(-120);
    } else if(event==="leave") {
      if(room.game && room.status==="PLAYING") {
        const result=applyAction(room.game,{type:"LEAVE",actor:user.id},Date.now());
        if(result.ok)room.game=result.state;
      }
      member.left=true;
      if(room.game?.phase==="GAME_OVER")room.status="FINISHED";
      if(room.status==="LOBBY" && room.hostId===user.id) {
        const successor=room.members.find((m:any)=>!m.left);
        if(successor)room.hostId=successor.id; else room.status="FINISHED";
      }
    }
    const version=await save(room,found.version,event); if(version===null)return json({ok:false,error:"conflict"},409);
    if(event==="leave")await presence(user.id,null); else await presence(user.id,room.code);
    await publish(room);
    if(event==="leave")await sendState(user.id,null);
    return json({ok:true,code:room.shortCode});
  } catch(error) {
    console.error("Lunaris edge room error",error);
    return json({ok:false,error:"server_error"},500);
  }
});
