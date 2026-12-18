import { randomInt, randomUUID } from "node:crypto";
import {
  MAX_PLAYERS,
  ROOM_CODE_LEN,
  type InputPointer,
  type PlayerJoin,
  type PlayerPublic,
  type RoomPhase,
  type RoomStatePayload,
  type GameResult as GameResultData,
} from "@wiiwooh/shared";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O

export interface Player {
  id: string;
  token: string;
  name: string;
  color: PlayerPublic["color"];
  motionReady: boolean;
  portrait: boolean;
  connected: boolean;
  socketId: string | null;
  lastSeq: number;
  lastPointerAt: number;
  pendingPointer?: InputPointer;
  pointerTimer?: NodeJS.Timeout;
  holdTimer?: NodeJS.Timeout;
}

export interface Room {
  code: string;
  hostToken: string;
  hostSocketId: string | null;
  phase: RoomPhase;
  mode: RoomStatePayload["mode"];
  game?: RoomStatePayload["game"];
  results?: GameResultData["results"];
  players: Map<string, Player>;
  active: Set<string>; // players who are in the current round
  hostTimer?: NodeJS.Timeout;
  countdownTimer?: NodeJS.Timeout;
}

export class Rooms {
  private byCode = new Map<string, Room>();

  get(code: string | undefined): Room | undefined {
    return code ? this.byCode.get(code) : undefined;
  }
  byHostToken(token: string): Room | undefined {
    for (const r of this.byCode.values()) if (r.hostToken === token) return r;
  }
  create(hostSocketId: string): Room {
    let code: string;
    do {
      code = Array.from({ length: ROOM_CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    } while (this.byCode.has(code));
    const room: Room = {
      code,
      hostToken: randomUUID(),
      hostSocketId,
      phase: "lobby",
      mode: "party",
      players: new Map(),
      active: new Set(),
    };
    this.byCode.set(code, room);
    return room;
  }
  delete(code: string) {
    this.byCode.delete(code);
  }
}

export type JoinResult =
  | { ok: true; player: Player; previousSocketId?: string | null }
  | { ok: false; error: string };

export function joinRoom(room: Room, input: Pick<PlayerJoin, "name" | "color" | "token">, socketId: string): JoinResult {
  const all = [...room.players.values()];
  if (input.token) {
    const existing = all.find((p) => p.token === input.token);
    if (existing) {
      // reclaim own slot (any phase; stays out of a running round)
      const previousSocketId = existing.socketId;
      clearTimeout(existing.holdTimer);
      existing.holdTimer = undefined;
      existing.connected = true;
      existing.socketId = socketId;
      return { ok: true, player: existing, previousSocketId };
    }
  }
  if (room.phase !== "lobby") return { ok: false, error: "game_in_progress" };
  if (all.length >= MAX_PLAYERS) return { ok: false, error: "room_full" };
  if (all.some((p) => p.color === input.color)) return { ok: false, error: "color_taken" };
  const player: Player = {
    id: randomUUID(),
    token: randomUUID(),
    name: input.name,
    color: input.color,
    motionReady: false,
    portrait: false,
    connected: true,
    socketId,
    lastSeq: -1,
    lastPointerAt: 0,
  };
  room.players.set(player.id, player);
  return { ok: true, player };
}

/** Returns an error code, or null when the host may start. Only connected players count. */
export function startBlocker(room: Room): string | null {
  const connected = [...room.players.values()].filter((p) => p.connected);
  if (connected.length === 0) return "no_players";
  if (connected.some((p) => !p.motionReady)) return "players_not_ready";
  return null;
}

export const snapshot = (room: Room): RoomStatePayload => ({
  code: room.code,
  state: room.phase,
  mode: room.mode,
  game: room.game,
  players: [...room.players.values()].map(({ id, name, color, motionReady, connected }) => ({
    id,
    name,
    color,
    motionReady,
    connected,
  })),
  results: room.results,
});
