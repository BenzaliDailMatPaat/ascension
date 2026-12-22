# Assets and licences
- Human model (3D demos, Player figure, muscle map): MakeHuman / MPFB2 base mesh, game_engine rig, weights and male body targets,
  from https://github.com/makehumancommunity/mpfb2, released CC0 (the repository's asset licence; its code is GPL and is not used).
  Source files are in `assets-src/makehuman/`. `node scripts/build-body.mjs` turns them into `public/body/`.
- Logo, icons, equipment, muscle region drawings and animations: original, in this repository.
- Fonts (bundled): Space Grotesk, Inter and JetBrains Mono, SIL Open Font License 1.1.
- UI icons: Lucide, ISC.
- Libraries: React, three.js, Motion, Recharts, Tailwind CSS, Vite, vite-plugin-pwa/Workbox (MIT); Dexie (Apache-2.0).
- No audio files. Sounds are synthesised at runtime.
