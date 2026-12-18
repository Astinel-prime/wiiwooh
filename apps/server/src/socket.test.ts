import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Server } from "socket.io";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import { EVENTS, type Ack, type RoomStatePayload } from "@wiiwooh/shared";
import { Rooms } from "./rooms";
import { registerHandlers } from "./socket";

type CreateAck = Ack<{ code: string; hostToken: string }>;
type JoinAck = Ack<{ playerId: string; token: string }>;

const emitAck = <T>(socket: ClientSocket, event: string, payload: unknown): Promise<T> =>
  new Promise((resolve) => {
    socket.emit(event, payload, (res: T) => resolve(res));
  });

const waitForRoomState = (
  socket: ClientSocket,
  predicate: (state: RoomStatePayload) => boolean,
  timeoutMs = 1500
): Promise<RoomStatePayload> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(EVENTS.roomState, handler);
      reject(new Error("Timed out waiting for matching room:state"));
    }, timeoutMs);
    const handler = (state: RoomStatePayload) => {
      if (!predicate(state)) return;
      clearTimeout(timer);
      socket.off(EVENTS.roomState, handler);
      resolve(state);
    };
    socket.on(EVENTS.roomState, handler);
  });

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const TEST_SLOT_HOLD_MS = 100;
const TEST_HOST_GRACE_MS = 150;

describe("socket player reconnection cleanup", () => {
  let httpServer: HttpServer;
  let io: Server;
  let rooms: Rooms;
  let url: string;
  let clients: ClientSocket[];

  const connectClient = async (): Promise<ClientSocket> => {
    const client = createClient(url, {
      transports: ["websocket"],
      reconnection: false,
    });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      client.once("connect", () => resolve());
      client.once("connect_error", (err) => reject(err));
    });
    return client;
  };

  beforeEach(async () => {
    clients = [];
    rooms = new Rooms();
    httpServer = createServer();
    io = new Server(httpServer);
    registerHandlers(io, rooms, TEST_SLOT_HOLD_MS, TEST_HOST_GRACE_MS);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", () => resolve()));
    const { port } = httpServer.address() as AddressInfo;
    url = ["http:", "//127.0.0.1:", String(port)].join("");
  });

  afterEach(async () => {
    for (const c of clients) {
      if (c.connected) c.disconnect();
      c.removeAllListeners();
    }
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
  it("removes a disconnected player after the lobby hold period expires", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const player = await connectClient();
  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Hold Test",
    color: "green",
  });
  if (!joined.ok) throw new Error(joined.error);

  const disconnectedStatePromise = waitForRoomState(
    host,
    (state) => state.players.some((p) => p.id === joined.playerId && !p.connected)
  );

  player.disconnect();
  await disconnectedStatePromise;

  const removedStatePromise = waitForRoomState(
    host,
    (state) => !state.players.some((p) => p.id === joined.playerId),
    2000
  );

  const removedState = await removedStatePromise;
  expect(removedState.players.some((p) => p.id === joined.playerId)).toBe(false);
});

it("preserves a player who reconnects before the lobby hold period expires", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const oldClient = await connectClient();
  const joined = await emitAck<JoinAck>(oldClient, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Reconnect",
    color: "green",
  });
  if (!joined.ok) throw new Error(joined.error);

  const disconnectedStatePromise = waitForRoomState(
    host,
    (state) => state.players.some((p) => p.id === joined.playerId && !p.connected)
  );

  oldClient.disconnect();
  await disconnectedStatePromise;

  await waitMs(30);

  const newClient = await connectClient();
  const reconnectedStatePromise = waitForRoomState(
    host,
    (state) => state.players.some((p) => p.id === joined.playerId && p.connected)
  );

  const reclaimed = await emitAck<JoinAck>(newClient, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Reconnect",
    color: "green",
    token: joined.token,
  });

  expect(reclaimed.ok).toBe(true);
  if (!reclaimed.ok) throw new Error(reclaimed.error);

  await reconnectedStatePromise;

  // Wait beyond the original hold period.
  await waitMs(TEST_SLOT_HOLD_MS + 50);

  const statePromise = waitForRoomState(
    host,
    (state) => state.mode === "coop"
  );

  const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, {
    mode: "coop",
  });
  expect(modeAck.ok).toBe(true);

  const state = await statePromise;
  expect(state.players.some((p) => p.id === joined.playerId && p.connected)).toBe(true);
});

  it("removes the previous live socket from the room, clears its data, and stops room:state broadcasts to it", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error(created.error);

    const oldClient = await connectClient();
    const firstStatePromise = waitForRoomState(oldClient, (s) => s.players.length === 1);
    const firstJoin = await emitAck<JoinAck>(oldClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Alice",
      color: "sky",
    });
    expect(firstJoin.ok).toBe(true);
    if (!firstJoin.ok) throw new Error(firstJoin.error);
    await firstStatePromise;

    const oldReceived: RoomStatePayload[] = [];
    oldClient.on(EVENTS.roomState, (state: RoomStatePayload) => oldReceived.push(state));

    const newClient = await connectClient();
    const reclaim = await emitAck<JoinAck>(newClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Alice",
      color: "sky",
      token: firstJoin.token,
    });
    expect(reclaim.ok).toBe(true);
    if (!reclaim.ok) throw new Error(reclaim.error);

    // Original player ID and token are preserved
    expect(reclaim.playerId).toBe(firstJoin.playerId);
    expect(reclaim.token).toBe(firstJoin.token);

    // Server-side membership and socket.data assertions
    const oldServerSocket = io.sockets.sockets.get(oldClient.id!);
    const newServerSocket = io.sockets.sockets.get(newClient.id!);
    expect(oldServerSocket).toBeDefined();
    expect(newServerSocket).toBeDefined();
    expect(oldServerSocket!.rooms.has(created.code)).toBe(false);
    expect(oldServerSocket!.data.roomCode).toBeUndefined();
    expect(oldServerSocket!.data.playerId).toBeUndefined();
    expect(newServerSocket!.rooms.has(created.code)).toBe(true);
    expect(newServerSocket!.data.roomCode).toBe(created.code);
    expect(newServerSocket!.data.playerId).toBe(firstJoin.playerId);

    const room = rooms.get(created.code)!;
    expect(room.players.get(firstJoin.playerId)?.socketId).toBe(newClient.id);

    // Observable behaviour: trigger a broadcast and confirm only newClient receives room:state
    const newStatePromise = waitForRoomState(newClient, (s) => s.mode === "coop");
    const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, { mode: "coop" });
    expect(modeAck.ok).toBe(true);
    const newState = await newStatePromise;
    expect(newState.mode).toBe("coop");

    await waitMs(50);
    expect(oldReceived).toHaveLength(0);
  });

  it("keeps the socket in the room when the same socket sends player:join twice", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const player = await connectClient();
    const first = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Bob",
      color: "orange",
    });
    if (!first.ok) throw new Error(first.error);

    const second = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Bob",
      color: "orange",
      token: first.token,
    });
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error(second.error);
    expect(second.playerId).toBe(first.playerId);
    expect(second.token).toBe(first.token);

    const serverSocket = io.sockets.sockets.get(player.id!)!;
    expect(serverSocket.rooms.has(created.code)).toBe(true);
    expect(serverSocket.data.roomCode).toBe(created.code);
    expect(serverSocket.data.playerId).toBe(first.playerId);

    const statePromise = waitForRoomState(player, (s) => s.mode === "coop");
    const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, { mode: "coop" });
    expect(modeAck.ok).toBe(true);
    const state = await statePromise;
    expect(state.mode).toBe("coop");
  });

  it("reconnects cleanly after the old socket has already disconnected", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const oldClient = await connectClient();
    const first = await emitAck<JoinAck>(oldClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Cara",
      color: "green",
    });
    if (!first.ok) throw new Error(first.error);

    const disconnectedStatePromise = waitForRoomState(
      host,
      (s) => s.players.some((p) => p.id === first.playerId && !p.connected)
    );
    oldClient.disconnect();
    const disconnectedState = await disconnectedStatePromise;
    expect(disconnectedState.players.find((p) => p.id === first.playerId)?.connected).toBe(false);

    const newClient = await connectClient();
    const reconnectedStatePromise = waitForRoomState(
      host,
      (s) => s.players.some((p) => p.id === first.playerId && p.connected)
    );
    const reclaim = await emitAck<JoinAck>(newClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Cara",
      color: "green",
      token: first.token,
    });
    expect(reclaim.ok).toBe(true);
    if (!reclaim.ok) throw new Error(reclaim.error);
    expect(reclaim.playerId).toBe(first.playerId);
    expect(reclaim.token).toBe(first.token);

    const reconnectedState = await reconnectedStatePromise;
    expect(reconnectedState.players.find((p) => p.id === first.playerId)?.connected).toBe(true);
  });

  it("keeps the reclaimed player connected when the old socket disconnects late", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const oldClient = await connectClient();
    const first = await emitAck<JoinAck>(oldClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Dan",
      color: "pink",
    });
    if (!first.ok) throw new Error(first.error);

    const newClient = await connectClient();
    const reclaim = await emitAck<JoinAck>(newClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Dan",
      color: "pink",
      token: first.token,
    });
    expect(reclaim.ok).toBe(true);
    if (!reclaim.ok) throw new Error(reclaim.error);

    // Late disconnect from old socket
    oldClient.disconnect();
    await waitMs(50);

    // Observable room:state broadcast confirms reclaimed player is still connected
    const statePromise = waitForRoomState(newClient, (s) => s.mode === "coop");
    const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, { mode: "coop" });
    expect(modeAck.ok).toBe(true);
    const state = await statePromise;
    const dan = state.players.find((p) => p.id === first.playerId);
    expect(dan?.connected).toBe(true);
    expect(rooms.get(created.code)?.players.get(first.playerId)?.socketId).toBe(newClient.id);
  });

  it("does not affect an existing player when an invalid token fails to join", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const existingClient = await connectClient();
    const first = await emitAck<JoinAck>(existingClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Eve",
      color: "sky",
    });
    if (!first.ok) throw new Error(first.error);

    const badClient = await connectClient();
    const badJoin = await emitAck<JoinAck>(badClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Eve",
      color: "sky",
      token: "invalid-token-does-not-match",
    });
    expect(badJoin.ok).toBe(false);

    const existingServerSocket = io.sockets.sockets.get(existingClient.id!)!;
    expect(existingServerSocket.rooms.has(created.code)).toBe(true);
    expect(existingServerSocket.data.roomCode).toBe(created.code);
    expect(existingServerSocket.data.playerId).toBe(first.playerId);
    expect(rooms.get(created.code)?.players.get(first.playerId)?.socketId).toBe(existingClient.id);

    const statePromise = waitForRoomState(existingClient, (s) => s.mode === "coop");
    const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, { mode: "coop" });
    expect(modeAck.ok).toBe(true);
    const state = await statePromise;
    expect(state.mode).toBe("coop");
  });

  it("does not clear or remove an old socket that has since joined as a different player", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const sharedClient = await connectClient();
    const playerOne = await emitAck<JoinAck>(sharedClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "PlayerOne",
      color: "sky",
    });
    if (!playerOne.ok) throw new Error(playerOne.error);

    // Same socket joins as a different player
    const playerTwo = await emitAck<JoinAck>(sharedClient, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "PlayerTwo",
      color: "orange",
    });
    if (!playerTwo.ok) throw new Error(playerTwo.error);
    expect(playerTwo.playerId).not.toBe(playerOne.playerId);

    // Another socket reclaims PlayerOne using PlayerOne's token
    const reclaimer = await connectClient();
    const reclaim = await emitAck<JoinAck>(reclaimer, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "PlayerOne",
      color: "sky",
      token: playerOne.token,
    });
    expect(reclaim.ok).toBe(true);
    if (!reclaim.ok) throw new Error(reclaim.error);

    // sharedClient still belongs to PlayerTwo and must keep its room membership and identity
    const sharedServerSocket = io.sockets.sockets.get(sharedClient.id!)!;
    expect(sharedServerSocket.rooms.has(created.code)).toBe(true);
    expect(sharedServerSocket.data.roomCode).toBe(created.code);
    expect(sharedServerSocket.data.playerId).toBe(playerTwo.playerId);

    const statePromise = waitForRoomState(sharedClient, (s) => s.mode === "coop");
    const modeAck = await emitAck<Ack>(host, EVENTS.roomSetMode, { mode: "coop" });
    expect(modeAck.ok).toBe(true);
    const state = await statePromise;
    expect(state.mode).toBe("coop");
  });

it("preserves the room when the host reconnects during the grace period", async () => {
  const host = await connectClient();

  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const originalRoom = rooms.get(created.code);
  expect(originalRoom).toBeDefined();

  host.disconnect();
  await waitMs(50);

  expect(originalRoom?.hostSocketId).toBeNull();
  expect(originalRoom?.hostTimer).toBeDefined();

  const reconnectedHost = await connectClient();

  const reclaimed = await emitAck<CreateAck>(
    reconnectedHost,
    EVENTS.roomCreate,
    { hostToken: created.hostToken }
  );

  expect(reclaimed.ok).toBe(true);
  if (!reclaimed.ok) throw new Error(reclaimed.error);

  expect(reclaimed.code).toBe(created.code);
  expect(rooms.get(created.code)).toBe(originalRoom);
  expect(originalRoom?.hostSocketId).toBe(reconnectedHost.id);
  expect(originalRoom?.hostTimer).toBeUndefined();
});
  it("stores game results and broadcasts them to the host and players", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const player = await connectClient();
    const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Results",
      color: "green",
    });
    if (!joined.ok) throw new Error(joined.error);

    const ready = await emitAck<Ack>(player, EVENTS.playerStatus, {
      motionReady: true,
      portrait: true,
    });
    expect(ready.ok).toBe(true);

    const playingPromise = waitForRoomState(
      host,
      (state) => state.state === "playing",
      4000
    );

    const started = await emitAck<Ack>(host, EVENTS.roomStart, {
      game: "fruit-slash",
    });
    expect(started.ok).toBe(true);
    await playingPromise;

    const expectedResults = [
      {
        playerId: joined.playerId,
        score: 100,
        disconnected: false,
      },
    ];

    const hostResultPromise = waitForRoomState(
      host,
      (state) => state.state === "results"
    );
    const playerResultPromise = waitForRoomState(
      player,
      (state) => state.state === "results"
    );

    const resultAck = await emitAck<Ack>(host, EVENTS.gameResult, {
      results: expectedResults,
    });

    expect(resultAck.ok).toBe(true);

    const [hostState, playerState] = await Promise.all([
      hostResultPromise,
      playerResultPromise,
    ]);

    expect(hostState.results).toEqual(expectedResults);
    expect(playerState.results).toEqual(expectedResults);
    expect(hostState.game).toBe("fruit-slash");
  });
    it("rejects duplicate player IDs in game results", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const player = await connectClient();
    const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Duplicate",
      color: "green",
    });
    if (!joined.ok) throw new Error(joined.error);

    await emitAck<Ack>(player, EVENTS.playerStatus, {
      motionReady: true,
      portrait: true,
    });

    const playingPromise = waitForRoomState(
      host,
      (state) => state.state === "playing",
      4000
    );

    const started = await emitAck<Ack>(host, EVENTS.roomStart, {
      game: "fruit-slash",
    });
    expect(started.ok).toBe(true);
    await playingPromise;

    const resultAck = await emitAck<Ack>(host, EVENTS.gameResult, {
      results: [
        { playerId: joined.playerId, score: 100, disconnected: false },
        { playerId: joined.playerId, score: 200, disconnected: false },
      ],
    });

    expect(resultAck.ok).toBe(false);
    expect(rooms.get(created.code)?.phase).toBe("playing");
  });
    it("clears stored results when returning to the lobby", async () => {
    const host = await connectClient();
    const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
    if (!created.ok) throw new Error(created.error);

    const player = await connectClient();
    const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
      roomCode: created.code,
      name: "Lobby",
      color: "green",
    });
    if (!joined.ok) throw new Error(joined.error);

    await emitAck<Ack>(player, EVENTS.playerStatus, {
      motionReady: true,
      portrait: true,
    });

    const playingPromise = waitForRoomState(
      host,
      (state) => state.state === "playing",
      4000
    );

    const started = await emitAck<Ack>(host, EVENTS.roomStart, {
      game: "fruit-slash",
    });
    expect(started.ok).toBe(true);
    await playingPromise;

    const resultAck = await emitAck<Ack>(host, EVENTS.gameResult, {
      results: [
        { playerId: joined.playerId, score: 100, disconnected: false },
      ],
    });
    expect(resultAck.ok).toBe(true);

    const lobbyPromise = waitForRoomState(
      host,
      (state) =>
        state.state === "lobby" &&
        state.results === undefined &&
        state.game === undefined
    );

    const backAck = await emitAck<Ack>(
      host,
      EVENTS.roomBackToLobby,
      {}
    );
    expect(backAck.ok).toBe(true);

    const lobbyState = await lobbyPromise;

    expect(lobbyState.results).toBeUndefined();
    expect(lobbyState.game).toBeUndefined();
  });


it("relays a player's first pointer sample to the host with the player ID", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const player = await connectClient();
  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Pointer",
    color: "orange",
  });
  if (!joined.ok) throw new Error(joined.error);

  const ready = await emitAck<Ack>(player, EVENTS.playerStatus, {
    motionReady: true,
    portrait: true,
  });
  expect(ready.ok).toBe(true);

  const playingPromise = waitForRoomState(
    host,
    (state) => state.state === "playing",
    4000
  );

  const started = await emitAck<Ack>(host, EVENTS.roomStart, {
    game: "fruit-slash",
  });
  expect(started.ok).toBe(true);

  await playingPromise;

  const pointerPromise = new Promise<{ x: number; y: number; playerId: string }>(
    (resolve, reject) => {
      const timer = setTimeout(() => {
        host.off(EVENTS.inputPointer, handler);
        reject(new Error("Timed out waiting for pointer relay"));
      }, 1000);

      const handler = (data: { x: number; y: number; playerId: string }) => {
        clearTimeout(timer);
        host.off(EVENTS.inputPointer, handler);
        resolve(data);
      };

      host.on(EVENTS.inputPointer, handler);
    }
  );

  player.emit(EVENTS.inputPointer, { x: 0.4, y: -0.3 });

  const relayed = await pointerPromise;

  expect(relayed).toEqual({
    x: 0.4,
    y: -0.3,
    playerId: joined.playerId,
  });
 });


it("relays only the latest pointer sample when updates arrive rapidly", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const player = await connectClient();
  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Pointer",
    color: "orange",
  });
  if (!joined.ok) throw new Error(joined.error);

  await emitAck<Ack>(player, EVENTS.playerStatus, {
    motionReady: true,
    portrait: true,
  });

  const playingPromise = waitForRoomState(
    host,
    (state) => state.state === "playing",
    4000
  );

  const started = await emitAck<Ack>(host, EVENTS.roomStart, {
    game: "fruit-slash",
  });
  expect(started.ok).toBe(true);

  await playingPromise;

  const firstPointerPromise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      host.off(EVENTS.inputPointer, handler);
      reject(new Error("Timed out waiting for first pointer"));
    }, 1000);

    const handler = () => {
      clearTimeout(timer);
      host.off(EVENTS.inputPointer, handler);
      resolve();
    };

    host.on(EVENTS.inputPointer, handler);
  });

  player.emit(EVENTS.inputPointer, { x: 0.1, y: 0.1 });
  await firstPointerPromise;

  const received: Array<{ x: number; y: number; playerId: string }> = [];

  let resolveSecond!: () => void;

  const secondPointerPromise = new Promise<void>((resolve) => {
    resolveSecond = resolve;
  });

  const handler = (data: { x: number; y: number; playerId: string }) => {
    received.push(data);
    if (received.length === 1) resolveSecond();
  };

  host.on(EVENTS.inputPointer, handler);

  player.emit(EVENTS.inputPointer, { x: 0.2, y: 0.2 });
  player.emit(EVENTS.inputPointer, { x: 0.4, y: 0.4 });
  player.emit(EVENTS.inputPointer, { x: 0.8, y: -0.6 });

  await Promise.race([
    secondPointerPromise,
    waitMs(1000).then(() => {
      throw new Error("Timed out waiting for latest pointer sample");
    }),
  ]);

  await waitMs(60);
  host.off(EVENTS.inputPointer, handler);

  expect(received).toHaveLength(1);
  expect(received[0]).toEqual({
    x: 0.8,
    y: -0.6,
    playerId: joined.playerId,
  });
});

it("relays pointer updates independently for multiple players", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const playerA = await connectClient();
  const playerB = await connectClient();

  const joinedA = await emitAck<JoinAck>(playerA, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "PlayerA",
    color: "orange",
  });
  if (!joinedA.ok) throw new Error(joinedA.error);

  const joinedB = await emitAck<JoinAck>(playerB, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "PlayerB",
    color: "sky",
  });
  if (!joinedB.ok) throw new Error(joinedB.error);

  for (const player of [playerA, playerB]) {
    const ready = await emitAck<Ack>(player, EVENTS.playerStatus, {
      motionReady: true,
      portrait: true,
    });
    expect(ready.ok).toBe(true);
  }

  const playingPromise = waitForRoomState(
    host,
    (state) => state.state === "playing",
    4000
  );

  const started = await emitAck<Ack>(host, EVENTS.roomStart, {
    game: "fruit-slash",
  });
  expect(started.ok).toBe(true);

  await playingPromise;

  const received: Array<{ x: number; y: number; playerId: string }> = [];

  const bothReceived = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      host.off(EVENTS.inputPointer, handler);
      reject(new Error("Timed out waiting for both pointer relays"));
    }, 1500);

    const handler = (data: { x: number; y: number; playerId: string }) => {
      received.push(data);

      if (received.length === 2) {
        clearTimeout(timer);
        host.off(EVENTS.inputPointer, handler);
        resolve();
      }
    };

    host.on(EVENTS.inputPointer, handler);
  });

  playerA.emit(EVENTS.inputPointer, { x: 0.3, y: 0.2 });
  playerB.emit(EVENTS.inputPointer, { x: -0.4, y: 0.5 });

  await bothReceived;

  expect(received).toHaveLength(2);
  expect(received).toContainEqual({
    x: 0.3,
    y: 0.2,
    playerId: joinedA.playerId,
  });
  expect(received).toContainEqual({
    x: -0.4,
    y: 0.5,
    playerId: joinedB.playerId,
  });
});

it("cancels a pending pointer relay when the player disconnects", async () => {
  const host = await connectClient();
  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const player = await connectClient();
  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "Pointer",
    color: "orange",
  });
  if (!joined.ok) throw new Error(joined.error);

  await emitAck<Ack>(player, EVENTS.playerStatus, {
    motionReady: true,
    portrait: true,
  });

  const playingPromise = waitForRoomState(
    host,
    (state) => state.state === "playing",
    4000
  );

  const started = await emitAck<Ack>(host, EVENTS.roomStart, {
    game: "fruit-slash",
  });
  expect(started.ok).toBe(true);

  await playingPromise;

  const received: Array<{ x: number; y: number; playerId: string }> = [];

  let resolveFirst!: () => void;
  const firstRelay = new Promise<void>((resolve) => {
    resolveFirst = resolve;
  });

  const handler = (data: { x: number; y: number; playerId: string }) => {
    received.push(data);
    if (received.length === 1) resolveFirst();
  };

  host.on(EVENTS.inputPointer, handler);

  // First sample is relayed and starts the throttle interval.
  player.emit(EVENTS.inputPointer, { x: 0.1, y: 0.1 });
  await Promise.race([
    firstRelay,
    waitMs(1000).then(() => {
      throw new Error("Timed out waiting for first pointer relay");
    }),
  ]);

  // This sample becomes pending because the throttle interval has not elapsed.
  player.emit(EVENTS.inputPointer, { x: 0.9, y: -0.9 });
  player.disconnect();

  // Allow the server to process the disconnect and the pending timer window.
  await waitMs(100);

  host.off(EVENTS.inputPointer, handler);

  expect(received).toEqual([
    {
      x: 0.1,
      y: 0.1,
      playerId: joined.playerId,
    },
  ]);
});

it("destroys the room when the host grace period expires", async () => {
  const host = await connectClient();
  const player = await connectClient();

  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "PlayerOne",
    color: "sky",
  });
  expect(joined.ok).toBe(true);

  const roomClosed = new Promise<{ code: string; message: string }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for room_closed")), 1000);
    player.once(EVENTS.error, (error) => {
      clearTimeout(timer);
      resolve(error);
    });
  });

  host.disconnect();

  const error = await roomClosed;

  expect(error.code).toBe("room_closed");
  expect(rooms.get(created.code)).toBeUndefined();
});

it("keeps a host-only room alive while the host is connected", async () => {
  const host = await connectClient();

  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  await waitMs(TEST_HOST_GRACE_MS * 2);

  const room = rooms.get(created.code);
  expect(room).toBeDefined();
  expect(room?.hostSocketId).toBe(host.id);
  expect(room?.players.size).toBe(0);
});

it("keeps the room alive when all players disconnect but the host remains", async () => {
  const host = await connectClient();
  const player = await connectClient();

  const created = await emitAck<CreateAck>(host, EVENTS.roomCreate, {});
  if (!created.ok) throw new Error(created.error);

  const joined = await emitAck<JoinAck>(player, EVENTS.playerJoin, {
    roomCode: created.code,
    name: "PlayerOne",
    color: "sky",
  });
  expect(joined.ok).toBe(true);

  player.disconnect();
  await waitMs(TEST_SLOT_HOLD_MS + 50);

  const room = rooms.get(created.code);
  expect(room).toBeDefined();
  expect(room?.hostSocketId).toBe(host.id);
  expect(room?.players.size).toBe(0);
});


});
