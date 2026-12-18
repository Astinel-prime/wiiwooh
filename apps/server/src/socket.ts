import type { Server } from "socket.io";
import {
  ActionRelay, Empty, EventName , EVENT_PHASES, EVENTS, GameResult, InputAction, InputPointer,
  COUNTDOWN_MS, HOST_GRACE_MS, POINTER_HZ, SLOT_HOLD_LOBBY_MS,
  PlayerJoin, PlayerStatus, RoomCreate, RoomKick, RoomSetMode, RoomStart,
  type Ack,
} from "@wiiwooh/shared";
import { joinRoom, snapshot, startBlocker, type Player, type Room, type Rooms } from "./rooms";

type Schema<T> = { safeParse(v: unknown): { success: true; data: T } | { success: false } };
const reply = <T extends object>(ack: unknown, res: Ack<T>) =>
  typeof ack === "function" && ack(res);
void ActionRelay; // contract is used by the host client; kept imported for later use

export function registerHandlers(
  io: Server,
  rooms: Rooms,
  slotHoldMs = SLOT_HOLD_LOBBY_MS,
  hostGraceMs = HOST_GRACE_MS
) {
 const broadcast = (room: Room) => io.to(room.code).emit(EVENTS.roomState, snapshot(room));
  const clearPendingPointer = (player: Player) => {
  clearTimeout(player.pointerTimer);
  player.pointerTimer = undefined;
  player.pendingPointer = undefined;
};
const schedulePlayerHold = (room: Room, player: Player) => {
  clearTimeout(player.holdTimer);
  player.holdTimer = undefined;

  if (player.connected || room.phase !== "lobby") return;

  const timer = setTimeout(() => {
    if (
      rooms.get(room.code) !== room ||
      room.players.get(player.id) !== player ||
      player.connected ||
      room.phase !== "lobby" ||
      player.holdTimer !== timer
    ) {
      return;
    }

    player.holdTimer = undefined;
    room.players.delete(player.id);
    broadcast(room);
  }, slotHoldMs);

  player.holdTimer = timer;
};
const schedulePointerRelay = (room: Room, player: Player) => {
  if (player.pointerTimer || !player.pendingPointer) return;

  const delay = Math.max(
    0,
    1000 / POINTER_HZ - (Date.now() - player.lastPointerAt)
  );

  player.pointerTimer = setTimeout(() => {
    player.pointerTimer = undefined;

    const data = player.pendingPointer;
    player.pendingPointer = undefined;

    if (
      !data ||
      !player.connected ||
      !player.socketId ||
      !room.hostSocketId ||
      room.phase !== "playing" ||
      !room.active.has(player.id)
    ) {
      return;
    }

    player.lastPointerAt = Date.now();

    io.to(room.hostSocketId).emit(EVENTS.inputPointer, {
      ...data,
      playerId: player.id,
    });
  }, delay);
};
  const destroyRoom = (room: Room) => {
    clearTimeout(room.hostTimer);
    clearTimeout(room.countdownTimer);
    room.players.forEach((p) => {
    clearPendingPointer(p);
    clearTimeout(p.holdTimer);
});
    io.to(room.code).emit(EVENTS.error, { code: "room_closed", message: "The host did not return." });
    io.in(room.code).socketsLeave(room.code);
    rooms.delete(room.code);
  };

  /** Back to lobby: drop round state, start slot-hold timers for disconnected players. */
  const enterLobby = (room: Room) => {
    clearTimeout(room.countdownTimer);
    room.phase = "lobby";
    room.game = undefined;
    room.results = undefined;
    room.active.clear();
    room.players.forEach(clearPendingPointer);
    for (const p of room.players.values()) {
  if (!p.connected) {
    schedulePlayerHold(room, p);
   }
  }
  };

  io.on("connection", (socket) => {
    const on = <T>(
      event: EventName,
      schema: Schema<T>,
      role: "host" | "player",
      fn: (room: Room, data: T, player: Player | undefined) => Ack | void
    ) =>
      socket.on(event, (raw: unknown, ack?: unknown) => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) return reply(ack, { ok: false, error: "invalid_payload" });
        const room = rooms.get(socket.data.roomCode);
        if (!room) return reply(ack, { ok: false, error: "no_room" });
        let player: Player | undefined;
        if (role === "host") {
          if (room.hostSocketId !== socket.id) return reply(ack, { ok: false, error: "not_host" });
        } else {
          player = room.players.get(socket.data.playerId);
          if (!player || player.socketId !== socket.id) return reply(ack, { ok: false, error: "not_player" });
        }
        const allowed = EVENT_PHASES[event];
        if (allowed && !allowed.includes(room.phase)) return reply(ack, { ok: false, error: "wrong_phase" });
        const res = fn(room, parsed.data, player);
        if (res) reply(ack, res);
      });

    // ---------- host creates or reclaims a room
    socket.on(EVENTS.roomCreate, (raw: unknown, ack?: unknown) => {
      const p = RoomCreate.safeParse(raw);
      if (!p.success) return reply(ack, { ok: false, error: "invalid_payload" });

      /*const previousRoom = rooms.get(socket.data.roomCode);
      if (previousRoom) {
        if (previousRoom.hostSocketId === socket.id) {
          previousRoom.hostSocketId = null;
          io.to(previousRoom.code).emit(EVENTS.hostStatus, { connected: false });
        }

        socket.leave(previousRoom.code);
        delete socket.data.roomCode;
      }*/

      let room = p.data.hostToken ? rooms.byHostToken(p.data.hostToken) : undefined;

      if (room) {
        const previousHostSocketId = room.hostSocketId;

        if (previousHostSocketId && previousHostSocketId !== socket.id) {
          const oldHostSocket = io.sockets.sockets.get(previousHostSocketId);

          if (oldHostSocket?.data.roomCode === room.code) {
            oldHostSocket.leave(room.code);
            delete oldHostSocket.data.roomCode;
          }
        }

        clearTimeout(room.hostTimer);
        room.hostTimer = undefined;
        room.hostSocketId = socket.id;

        if (room.phase !== "lobby") enterLobby(room);
      } else {
        room = rooms.create(socket.id);
      }

      socket.data.roomCode = room.code;
      socket.join(room.code);

      reply(ack, { ok: true, code: room.code, hostToken: room.hostToken });
      io.to(room.code).emit(EVENTS.hostStatus, { connected: true });
      broadcast(room);
    });


    // ---------- phone joins or reclaims a slot
    socket.on(EVENTS.playerJoin, (raw: unknown, ack?: unknown) => {
      const p = PlayerJoin.safeParse(raw);
      if (!p.success) return reply(ack, { ok: false, error: "invalid_payload" });
      const room = rooms.get(p.data.roomCode);
      if (!room) return reply(ack, { ok: false, error: "room_not_found" });
      const r = joinRoom(room, p.data, socket.id);
      if (!r.ok) return reply(ack, r);
      if (r.previousSocketId && r.previousSocketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(r.previousSocketId);
        if (oldSocket && oldSocket.data.roomCode === room.code && oldSocket.data.playerId === r.player.id) {
          oldSocket.leave(room.code);
          delete oldSocket.data.roomCode;
          delete oldSocket.data.playerId;
        }
      }
      socket.data.roomCode = room.code;
      socket.data.playerId = r.player.id;
      socket.join(room.code);
      const joined = { playerId: r.player.id, token: r.player.token };
      reply(ack, { ok: true, ...joined });
      socket.emit(EVENTS.playerJoined, joined);
      socket.emit(EVENTS.hostStatus, { connected: room.hostSocketId !== null });
      broadcast(room);
    });

    // ---------- phone -> server
    on(EVENTS.playerStatus, PlayerStatus, "player", (room, d, player) => {
      player!.motionReady = d.motionReady;
      player!.portrait = d.portrait;
      broadcast(room);
      return { ok: true };
    });

    on(EVENTS.inputPointer, InputPointer, "player", (room, d, player) => {
  if (!room.hostSocketId || !room.active.has(player!.id)) return;

  player!.pendingPointer = d;
  schedulePointerRelay(room, player!);
});

    on(EVENTS.inputAction, InputAction, "player", (room, d, player) => {
      if (!room.hostSocketId || !room.active.has(player!.id)) return;
      if (d.seq <= player!.lastSeq) return; // duplicate or stale
      player!.lastSeq = d.seq;
      io.to(room.hostSocketId).emit(EVENTS.inputAction, { ...d, playerId: player!.id });
    });

    // ---------- host -> server
    on(EVENTS.roomSetMode, RoomSetMode, "host", (room, d) => {
      room.mode = d.mode;
      broadcast(room);
      return { ok: true };
    });

    on(EVENTS.roomKick, RoomKick, "host", (room, d) => {
      const p = room.players.get(d.playerId);
      if (!p) return { ok: false, error: "no_such_player" };
      clearPendingPointer(p);
      clearTimeout(p.holdTimer);
      room.players.delete(p.id);
      if (p.socketId) {
        io.to(p.socketId).emit(EVENTS.error, { code: "kicked", message: "The host removed you." });
        io.sockets.sockets.get(p.socketId)?.leave(room.code);
      }
      broadcast(room);
      return { ok: true };
    });

    on(EVENTS.roomStart, RoomStart, "host", (room, d) => {
      const blocker = startBlocker(room);
      if (blocker) return { ok: false, error: blocker };
      room.game = d.game;
      room.phase = "countdown";
      room.active = new Set([...room.players.values()].filter((p) => p.connected).map((p) => p.id));
      room.players.forEach((p) => {
  clearPendingPointer(p);
  clearTimeout(p.holdTimer);
  p.holdTimer = undefined;
  p.lastSeq = -1;
});

    broadcast(room);
      room.countdownTimer = setTimeout(() => {
        room.phase = "playing";
        broadcast(room);
      }, COUNTDOWN_MS);
      return { ok: true };
    });

    on(EVENTS.gameResult, GameResult, "host", (room, data) => {
  room.results = data.results.map((result) => ({ ...result }));
  room.phase = "results";
  room.active.clear();
  broadcast(room);
  return { ok: true };
});

    on(EVENTS.roomBackToLobby, Empty, "host", (room) => {
      enterLobby(room);
      broadcast(room);
      return { ok: true };
    });

    // ---------- disconnects
    socket.on("disconnect", () => {
      const room = rooms.get(socket.data.roomCode);
      if (!room) return;
      if (room.hostSocketId === socket.id) {
        room.hostSocketId = null;
        io.to(room.code).emit(EVENTS.hostStatus, { connected: false });
        const hostTimer = setTimeout(() => {
       if (
          rooms.get(room.code) !== room ||
          room.hostSocketId !== null ||
          room.hostTimer !== hostTimer
          )    {
           return;
         }

          room.hostTimer = undefined;
          destroyRoom(room);
        },  hostGraceMs);

       room.hostTimer = hostTimer;
        return;
      }
      const player = room.players.get(socket.data.playerId);
      if (!player || player.socketId !== socket.id) return; // stale socket after a reclaim
      player.connected = false;
      player.socketId = null;
      clearPendingPointer(player);
      room.active.delete(player.id); // removed from the running round immediately
     if (room.phase === "lobby") {
  schedulePlayerHold(room, player);
      }
      broadcast(room);
    });
  });
}
