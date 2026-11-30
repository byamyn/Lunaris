import type { PlayerView } from "@lunaris/game-engine";

/** Socket.IO events the client may emit (all take an ack callback). */
export const CLIENT_EVENTS = [
  "room:create", "room:join", "room:leave", "room:settings", "room:start", "game:action", "chat:send"
] as const;

/** Socket.IO events the server emits. */
export const SERVER_EVENTS = { ready: "server:ready", state: "state", chat: "chat:msg", history: "chat:history" } as const;

export type ChatChannel = "day" | "wolves" | "dead";

export interface ChatMessage {
  channel: ChatChannel;
  from: { id: string; name: string };
  text: string;
  at: number;
}

export interface MemberInfo { id: string; name: string; connected: boolean; isHost: boolean }

export interface RoomSettings { discussionSec: number; voteSec: number; publicVotes: boolean }

export interface RoomInfo {
  code: string;
  hostId: string;
  status: "LOBBY" | "PLAYING" | "FINISHED";
  members: MemberInfo[];
  settings: RoomSettings;
  minPlayers: number;
  maxPlayers: number;
}

/** The only game payload a client ever receives: its own projection. */
export interface StateMessage { serverNow: number; room: RoomInfo; view: PlayerView | null }

export type ClientAction =
  | { type: "GUARD" | "SEER" | "VOTE"; target: string | null }
  | { type: "WOLF_VOTE" | "HUNTER_SHOOT"; target: string }
  | { type: "WITCH"; save: boolean; poison: string | null };

export type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };
