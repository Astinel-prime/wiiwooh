
import { describe, expect, it } from "vitest";
import {
  GameResult,
  HostStatus,
  InputAction,
  InputPointer,
  PlayerJoined,
  PlayerPublic,
  RoomCode,
  RoomStatePayload,
} from "./schemas";
import { angleToVector, normalizeAngle, swingAngle } from "./angle";

describe("schemas", () => {
  it("accepts valid pointer input and rejects invalid values", () => {
    expect(InputPointer.safeParse({ x: 0.5, y: -0.5 }).success).toBe(true);
    expect(InputPointer.safeParse({ x: 2, y: 0 }).success).toBe(false);
    expect(InputPointer.safeParse({ x: 0, y: 0, extra: 1 }).success).toBe(false);
  });

  it("accepts valid fire and swing actions", () => {
    expect(InputAction.safeParse({
      kind: "fire", seq: 1, x: 0.2, y: -0.4,
    }).success).toBe(true);

    expect(InputAction.safeParse({
      kind: "swing", seq: 2, angle: Math.PI / 2, strength: 0.8,
    }).success).toBe(true);
  });

  it("rejects invalid action values", () => {
    expect(InputAction.safeParse({
      kind: "fire", seq: -1, x: 0, y: 0,
    }).success).toBe(false);

    expect(InputAction.safeParse({
      kind: "swing", seq: 1, angle: 4, strength: 0.5,
    }).success).toBe(false);
  });

  it("normalizes room codes and rejects I and O", () => {
    expect(RoomCode.parse(" abcd ")).toBe("ABCD");
    expect(RoomCode.safeParse("ABIO").success).toBe(false);
  });

  it("rejects extra fields in server-to-client payloads", () => {
    expect(HostStatus.safeParse({
      connected: true, extra: true,
    }).success).toBe(false);

    expect(PlayerJoined.safeParse({
      playerId: "player-1", token: "token-1", extra: true,
    }).success).toBe(false);

    expect(PlayerPublic.safeParse({
      id: "player-1",
      name: "Ada",
      color: "sky",
      motionReady: true,
      connected: true,
      extra: true,
    }).success).toBe(false);
  });

  it("rejects duplicate player IDs in game results", () => {
  const result = GameResult.safeParse({
    results: [
      { playerId: "p1", score: 100, disconnected: false },
      { playerId: "p1", score: 200, disconnected: false },
    ],
  });

  expect(result.success).toBe(false);
});

  it("accepts valid game results", () => {
    expect(GameResult.safeParse({
      results: [
        { playerId: "p1", score: 100, disconnected: false },
        { playerId: "p2", score: 80, disconnected: false },
      ],
    }).success).toBe(true);
  });

  it("rejects extra fields in room state", () => {
    expect(RoomStatePayload.safeParse({
      code: "ABCD",
      state: "lobby",
      mode: "party",
      players: [],
      extra: true,
    }).success).toBe(false);
  });
});

describe("angle utilities", () => {
  it("calculates screen-space swing angles", () => {
    expect(swingAngle(1, 0)).toBeCloseTo(0);
    expect(swingAngle(0, 1)).toBeCloseTo(Math.PI / 2);
    expect(swingAngle(-1, 0)).toBeCloseTo(Math.PI);
  });

  it("converts angles to direction vectors", () => {
    expect(angleToVector(0).x).toBeCloseTo(1);
    expect(angleToVector(0).y).toBeCloseTo(0);
    expect(angleToVector(Math.PI / 2).x).toBeCloseTo(0);
    expect(angleToVector(Math.PI / 2).y).toBeCloseTo(1);
  });

  it("normalizes angles", () => {
    expect(normalizeAngle(2 * Math.PI + 0.5)).toBeCloseTo(0.5);
    expect(normalizeAngle(-0.5)).toBeCloseTo(-0.5);
    expect(normalizeAngle(3 * Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
  });
});
