# Architecture

```
screens/  -> ui/context (live queries) -> lib/db (IndexedDB via Dexie)
screens/  -> engine/actions (writes)   -> engine/rules (pure logic)
three/pose (joints, pure) -> three/scene (WebGL) or SVG fallback in three/Demo
```

- **State:** the database is the source of truth; `useLiveQuery` re-renders on writes. The active workout keeps a local copy and saves on every change.
- **Reset:** `reconcile()` runs at start, on resume and when the date changes. It walks each elapsed date once and is safe to repeat.
- **Rewards:** the XP table's primary key is the reward key, so duplicates cannot be stored. Total XP is always summed, never cached.
- **Animation:** each exercise returns pelvis, spine, hand and foot targets over time; two-bone inverse kinematics solves elbows and knees.
- **Performance:** three.js and charts are lazy chunks; rendering pauses off-screen; low quality drops antialiasing and pixel ratio.
- **Offline:** Workbox precaches the whole build, including fonts.
- **Routing:** URL hash, so any static host works.
