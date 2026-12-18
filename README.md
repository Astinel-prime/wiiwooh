# 🕹️ wiiwooh

**Your phone is the controller. Your computer runs the games.**

wiiwooh is a browser-based motion arcade. Open the host page on a computer, scan the QR code (or type the room code) on your phone, and your phone becomes a motion controller. No app to install. Up to 4 players per room.



## Status

🚧 Under active development as part of **OpenCode '26** (13 Dec 2026 to about 27 Jan 2027). Feature freeze: **16 Jan 2027**. Open tasks are in the [Issues tab](../../issues).

## What works today

- Host page with a real room, QR code and room code
- Room server: player identity, reconnect, state machine, validation
- Shared event contract with Zod schemas
- `/dev/mock`: test game input with your mouse and keyboard, no phone needed

## Planned

- Phone controller flow: motion permission, calibration, recenter, sensitivity
- Two games: **Fruit Slash** (swing your phone) and **Target Rush** (tilt to aim, tap to fire)
- Party mode (individual scores) and, if time permits, co-op
- Host lobby, results screen and local high scores

## Quick start

```bash
git clone https://github.com/<your-username>/wiiwooh.git
cd wiiwooh
npm ci
npm run dev
```

Then open `https://localhost:5173/host` (plain `http://` if you have no certificate).

**No phone? Open `/dev/mock`.** It lets you work on games and UI with just a mouse and keyboard.

Testing on a real phone needs an HTTPS certificate the phone trusts. The steps are in [SETUP.md](SETUP.md).

Requirements: Node.js 22+ (`nvm use` reads `.nvmrc`).

## How it works

```
Phone (motion sensors)  ──▶  Room server (Socket.IO)  ──▶  Host browser (Phaser games)
```

- The **phone** reads its own sensors and sends game-ready input.
- The **server** manages rooms, players and message relaying. It does not run game logic.
- The **host browser** runs the game, physics and scoring.

See [ARCHITECTURE.md](ARCHITECTURE.md) for details.

## Repository layout

```
apps/web                 React app (host screen, controller, games)
apps/server              Express + Socket.IO room server
packages/shared          Event names, Zod schemas, constants
packages/motion-engine   Sensors, calibration, pointer, swing, smoothing
contributors/            Contributor files (see Issue #0)
design/                  Logo and screen designs
```

## Tech stack

React • Vite • TypeScript • Tailwind CSS • Phaser • Node.js • Express • Socket.IO • Zod • npm workspaces

## Contributing

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SETUP.md](SETUP.md).
2. Pick an open issue and comment **"I'll take this"**.
3. Wait to be assigned, then fork, branch and open a pull request.
4. The first line of your PR description must be `Issue : #<issue_number>`.

Questions? Join us on [Discord](https://discord.com/invite/SxBATvUPnC).

## Security

wiiwooh is a LAN party project, not hardened for the public internet. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
