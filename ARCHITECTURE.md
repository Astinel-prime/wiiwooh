# Architecture

wiiwooh is a browser-based motion arcade. A computer (the **host**) runs the games. Phones join by QR code or room code and act as motion controllers. No native app is needed.

```mermaid
flowchart LR
    phone["📱 Phone /play<br/>motion engine"] -- "pointer + actions" --> server["🔀 Node server<br/>rooms, identity, relay"]
    server -- "inputs, slot-tagged" --> host["🖥 Host /host<br/>React + Phaser games"]
    host -- "start, results, kick" --> server
    server -- "room:state" --> phone
```

## Stack

| Area | Choice |
|---|---|
| Frontend | React + Vite + TypeScript, Tailwind, Zustand |
| Games | Phaser (one instance, one scene per game) |
| Backend | Node.js, Express, Socket.IO |
| Validation | Zod on inbound events |
| Shared code | `packages/shared` (types, schemas, constants) |
| Persistence | None. Rooms live in memory; high scores use `localStorage` |

## Repository layout

```
apps/web            React app: /host and /play
apps/server         Express + Socket.IO
packages/shared     Types, Zod schemas, constants
packages/motion-engine   Sensors, calibration, pointer, swing, smoothing
```

## Who owns what

- **Host browser:** rendering, gameplay state, physics, collisions, scoring.
- **Phone:** reads sensors, processes them locally, sends game-ready input only (no raw sensor streams).
- **Server:** rooms, player identity, motion-ready status, relaying. Only the host connection may start or end games, kick players or submit results.
- **Trust model:** LAN party. The host is trusted to report results.

## Room states

`lobby → countdown → playing → results`. The server rejects events that do not fit the current state.

## Input model

| Input | Type | Handling |
|---|---|---|
| `pointer` (x, y in -1..1) | Continuous | Latest-state-wins; stale values are dropped |
| `swing` (angle, strength, seq) | Discrete | Sequence number per player; duplicates ignored |
| `fire` (x, y, seq) | Discrete | Hit test uses the x, y sent with the event |

Angle convention: screen space, 0 = right, positive = clockwise, range -π to π.

## Motion engine (phone side)

- **Pointer mode:** `deviceorientation` → screen orientation fix → subtract calibration baseline → dead zone → sensitivity → EMA smoothing → clamp to ±1.
- **Swing mode:** `devicemotion` rotation rate → noise filter → threshold peak → one event → cooldown.
- Phone is held **landscape**. Motion sensors need **HTTPS**.

## Players and reconnects

- Server issues a player ID and a reconnect token (kept in the phone's `localStorage`).
- Disconnect during a game: removed from that game, score kept and marked disconnected, slot reserved. The token reclaims the slot in the lobby.
- Host refresh: host token in `sessionStorage`, 15 s grace period, running game aborts to the lobby.
- Start is enabled only when every connected player is `motionReady`. The host can kick players.

## Game structure

One Phaser instance with a scene per game (`FruitSlashScene`, `TargetRushScene`). React handles lobby, results and controller UI. The `InputAdapter` is the **only** bridge from app state into scenes. Scenes never import Socket.IO or Zustand and clean up listeners and timers on shutdown.

## Constants (`packages/shared/constants.ts`)

`MAX_PLAYERS = 4`, `HOST_GRACE_MS = 15000`, `SLOT_HOLD_LOBBY_MS = 60000`, `POINTER_HZ = 30`, `ROOM_CODE_LEN = 4`.

### Room Lifecycle

- A room remains alive as long as its host is connected, regardless of player count.
- When the host disconnects, a 15-second grace period begins.
- If the host reconnects within that period, the existing room is preserved.
- If the host does not reconnect, the room is destroyed.
- Disconnected player slots are held for 60 seconds while the room is in the lobby.
- All players may disconnect without destroying a room whose host remains connected.