import { z } from "zod";
import { GAMES, MAX_PLAYERS, MODES, PLAYER_COLORS, ROOM_CODE_LEN, ROOM_PHASES } from "./constants";

const unit = z.number().min(-1).max(1);
const seq = z.number().int().nonnegative();
const id = z.string().min(1).max(64);

// letters only, no I or O
export const RoomCode = z.string().trim().toUpperCase().length(ROOM_CODE_LEN).regex(/^[A-HJ-NP-Z]+$/);
export const PlayerName = z.string().trim().min(1).max(12);

// ---- phone -> server
export const PlayerJoin = z
  .object({ roomCode: RoomCode, name: PlayerName, color: z.enum(PLAYER_COLORS), token: id.optional() })
  .strict();
export const PlayerStatus = z.object({ motionReady: z.boolean(), portrait: z.boolean() }).strict();
export const InputPointer = z.object({ x: unit, y: unit }).strict();

const Fire = z.object({ kind: z.literal("fire"), seq, x: unit, y: unit }).strict();
const Swing = z
  .object({ kind: z.literal("swing"), seq, angle: z.number().min(-Math.PI).max(Math.PI), strength: z.number().min(0).max(1) })
  .strict();
export const InputAction = z.discriminatedUnion("kind", [Fire, Swing]);

// ---- host -> server
export const RoomCreate = z.object({ hostToken: id.optional() }).strict();
export const RoomSetMode = z.object({ mode: z.enum(MODES) }).strict();
export const RoomStart = z.object({ game: z.enum(GAMES) }).strict();
export const RoomKick = z.object({ playerId: id }).strict();
const GameResultEntry = z.object({
  playerId: id,
  score: z.number().int().min(-100000).max(100000),
  disconnected: z.boolean(),
}).strict();

const GameResults = z.array(GameResultEntry).max(MAX_PLAYERS).superRefine((results, ctx) => {
  const ids = results.map((result) => result.playerId);

  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: "custom",
      message: "Duplicate player IDs in results",
    });
  }
});

export const GameResult = z.object({
  results: GameResults,
}).strict();

// ---- server -> clients
export const PlayerPublic = z.object({
  id,
  name: PlayerName,
  color: z.enum(PLAYER_COLORS),
  motionReady: z.boolean(),
  connected: z.boolean(),
}).strict();
export const RoomStatePayload = z.object({
  code: RoomCode,
  state: z.enum(ROOM_PHASES),
  mode: z.enum(MODES),
  game: z.enum(GAMES).optional(),
  players: z.array(PlayerPublic).max(MAX_PLAYERS),
  results: GameResults.optional(),
}).strict();
export const PlayerJoined = z.object({ playerId: id, token: id }).strict();
export const HostStatus = z.object({ connected: z.boolean() }).strict();
export const ErrorPayload = z.object({ code: z.string(), message: z.string() }).strict();
export const Empty = z.object({}).strict();

// relayed to host: same payload plus playerId
export const PointerRelay = InputPointer.extend({ playerId: id });
export const ActionRelay = z.discriminatedUnion("kind", [Fire.extend({ playerId: id }), Swing.extend({ playerId: id })]);

// ---- types
export type PlayerJoin = z.infer<typeof PlayerJoin>;
export type PlayerStatus = z.infer<typeof PlayerStatus>;
export type InputPointer = z.infer<typeof InputPointer>;
export type InputAction = z.infer<typeof InputAction>;
export type RoomCreate = z.infer<typeof RoomCreate>;
export type RoomSetMode = z.infer<typeof RoomSetMode>;
export type RoomStart = z.infer<typeof RoomStart>;
export type RoomKick = z.infer<typeof RoomKick>;
export type GameResult = z.infer<typeof GameResult>;
export type PlayerPublic = z.infer<typeof PlayerPublic>;
export type RoomStatePayload = z.infer<typeof RoomStatePayload>;
export type PointerRelay = z.infer<typeof PointerRelay>;
export type ActionRelay = z.infer<typeof ActionRelay>;
export type PlayerJoined = z.infer<typeof PlayerJoined>;
export type HostStatus = z.infer<typeof HostStatus>;
export type ErrorPayload = z.infer<typeof ErrorPayload>;
export type Empty = z.infer<typeof Empty>;
