import type { ROOM_PHASES } from "./constants";

export type RoomPhase = (typeof ROOM_PHASES)[number];

export const EVENTS = {
  // phone -> server
  playerJoin: "player:join",
  playerStatus: "player:status",
  inputPointer: "input:pointer", // also server -> host (with playerId)
  inputAction: "input:action", // also server -> host (with playerId)
  // host -> server
  roomCreate: "room:create",
  roomSetMode: "room:setMode",
  roomStart: "room:start",
  roomKick: "room:kick",
  gameResult: "game:result",
  roomBackToLobby: "room:backToLobby",
  // server -> clients
  roomState: "room:state",
  playerJoined: "player:joined",
  hostStatus: "host:status",
  error: "error",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

/** Events not listed here are allowed in any phase. */
export const EVENT_PHASES: Partial<
  Record<EventName, readonly RoomPhase[]>
> = {
  [EVENTS.inputPointer]: ["playing"],
  [EVENTS.inputAction]: ["playing"],
  [EVENTS.roomSetMode]: ["lobby"],
  [EVENTS.roomStart]: ["lobby"],
  [EVENTS.roomKick]: ["lobby"],
  [EVENTS.gameResult]: ["playing"],
  [EVENTS.roomBackToLobby]: ["results"],
};

export type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };
