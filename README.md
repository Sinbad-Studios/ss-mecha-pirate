# Mecha Pirate

A boss fight in the browser: an 18 m pirate mech against an 800 m titan on an island city at sunset.

## Run it locally
    python3 -m http.server 8080
Then open http://localhost:8080. It has to be served; opening index.html as a file will not work.
Add `?skip` to skip the intro, `?skip&round=2` to start at the last round (0, 1 or 2).
God mode (no damage, 1 second cooldowns) for testing: the button on the title and pause screens, or G at any time.
Every page load builds a new city. Add `?seed=123` to get the same one each time; `__game.city.seed` in the console shows the current seed.

## Layout
- `src/main.js` game loop, player, combat, camera. `abilities.js` Broadside, Chain Bind, Mirror Tide (`ABIL` tuning table). `titan.js` boss rig, attacks, `ROUNDS` tuning table.
  `layout.js` plans the island from a seed (`PLAN` tuning table), `city.js` builds and draws it. `mech.js`, `fx.js`, `engine.js` (sky, fog, post), `hud.js`, `audio.js`, `input.js`.
  `heli.js` news and army helicopters, `impact.js` and `ragdoll.js` the titan's arm hit and the mech knocked limp, `jaw.js` the titan's mouth.
- `assets/audio/` recorded hits; every other sound is synthesised in `audio.js`. Original recordings (`*.wav`) stay out of the repo.
- `assets/` packed models and textures. `lib/three.js` bundled Three.js. No build step.
- `tools/blender/` scripts that build the models (Blender 5.2, headless); `tools/pack.mjs` compresses the results.
- `tools/check-layout.mjs` checks many seeds for overlaps and buildings on roads or in water: `node tools/check-layout.mjs 300`.
- `CREDITS.md` asset sources and licences. `docs/design.md` the design.

## Phones
`src/device.js` detects touch devices: they get on-screen controls (`src/touch.js`) and a lighter renderer with the small textures in `assets/tex/m/`.
After changing a texture that has a small copy, remake it: `cwebp -q 80 -resize W H assets/tex/X.webp -o assets/tex/m/X.webp`.
Test on a computer with `?touch` (add `&full` for full graphics) or `?lite`.

## Hosting
The playtest shim and splash scripts in `<head>` must stay. Progress is reported with `window.Playtest?.progress(round, label)`.
