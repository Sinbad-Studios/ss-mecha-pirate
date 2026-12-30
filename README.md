# Mecha Pirate

A boss fight in the browser: an 18 m pirate mech against an 800 m titan on an island city at sunset.

## Run it locally
    python3 -m http.server 8080
Then open http://localhost:8080. It has to be served; opening index.html as a file will not work.
Add `?skip` to skip the intro, `?skip&round=2` to start at the last round (0, 1 or 2).
God mode (no damage) for testing: the button on the title and pause screens, or G at any time.
Every page load builds a new city. Add `?seed=123` to get the same one each time; `__game.city.seed` in the console shows the current seed.

## Layout
- `src/main.js` game loop, player, combat, camera. `abilities.js` Broadside, Chain Bind, Mirror Tide, Black Flag (`ABIL` tuning table). `titan.js` boss rig, attacks, `ROUNDS` tuning table.
  `layout.js` plans the island from a seed (`PLAN` tuning table), `city.js` builds and draws it. `mech.js`, `fx.js`, `engine.js` (sky, fog, post), `hud.js`, `audio.js`, `input.js`.
- `assets/` packed models and textures. `lib/three.js` bundled Three.js. No build step.
- `tools/blender/` scripts that build the models (Blender 5.2, headless); `tools/pack.mjs` compresses the results.
- `tools/check-layout.mjs` checks many seeds for overlaps and buildings on roads or in water: `node tools/check-layout.mjs 300`.
- `CREDITS.md` asset sources and licences. `docs/design.md` the design.

## Hosting
The playtest shim and splash scripts in `<head>` must stay. Progress is reported with `window.Playtest?.progress(round, label)`.
