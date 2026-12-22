# ASCENSION

An offline-first calisthenics tracker that turns training into an RPG. No account, no server, no tracking: your data stays on your device.

**Live demo:** https://ascension-zali.pages.dev/ (installable on Android, Windows and iOS)

| Today | Progress |
|---|---|
| ![Today](screenshots/today.png) | ![Progress](screenshots/progress.png) |
| **Player** | **Exercise demo** |
| ![Player](screenshots/player.png) | ![Exercise demo](screenshots/exercise-demo.png) |

_Screenshots use sample data._

## Features
- Weekly training schedule with A/B alternation, rest days, pauses and streaks
- 42 exercises with animated 3D demonstrations and muscle highlighting
- XP, levels, attributes, rank trials, a skill tree and achievements
- Front and back muscle activity map built from logged sets
- Meal, water, sleep, body and private photo logs
- Backup and restore as a single file
- Installable PWA that works fully offline

## Built with
React, TypeScript, Vite, Dexie (IndexedDB), three.js, Recharts, Workbox, Vitest. Hosted on Cloudflare Pages.

## Engineering notes
- **Offline first:** the whole app, including the 3D model, is cached by a service worker.
- **Safe rewards:** each XP grant has a unique database key, so the same reward cannot be stored twice.
- **Dates:** all days are Asia/Manila calendar dates, so results do not depend on the device time zone.
- **3D:** a CC0 human mesh is prepared by a build script, then posed with inverse kinematics.
- **Privacy:** no network calls at runtime beyond loading the app itself, with a strict content security policy.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it
Needs Node.js 22 or newer.

```powershell
npm install
npm run dev
```

Tests and production build:

```powershell
npm test
npm run build
```

## How it was built
I directed the requirements, design feedback, testing and deployment, and an AI coding agent (Claude Code) wrote most of the code.

## Limitations
- Exercise animations are hand-written, not motion capture, and no fitness professional has reviewed them.
- The muscle map shows what your sets targeted. It does not measure growth, fatigue or recovery.
- Reminders only fire while the app is open or recently in the background.
- No sync between devices.

## Credits
Human model from MakeHuman / MPFB2 assets (CC0). Fonts under the SIL Open Font License. Icons by Lucide. Details in [docs/ASSETS.md](docs/ASSETS.md).
