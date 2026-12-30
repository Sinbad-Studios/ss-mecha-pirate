# Mecha Pirate

Two boss fights in the browser: an 18 m pirate mech against an 800 m titan, then the tentacled Dreadtide, on an island city at sunset.

## Run it locally
    python3 -m http.server 8080
Then open http://localhost:8080. It has to be served; opening index.html as a file will not work.
Add `?skip` to skip the intro, `?skip&round=2` to start at the last round (0, 1 or 2), `?aura` to turn on the boss's radioactive aura (off by default).
God mode (no damage, 1 second cooldowns) for testing: the button on the title and pause screens, or G at any time.
Add `?boss=2` to the address to start at the second boss.
Every page load builds a new city. Add `?seed=123` to get the same one each time; `__game.city.seed` in the console shows the current seed.

## Layout
- `src/main.js` game loop, player, combat, camera. `abilities.js` Broadside, Mirror Tide (`ABIL` tuning table). `titan.js` boss rig, attacks, `ROUNDS` tuning table.
  `layout.js` plans the island from a seed (`PLAN` tuning table), `city.js` builds and draws it. `mech.js`, `fx.js`, `engine.js` (sky, fog, post), `hud.js`, `audio.js`, `input.js`.
  `kraken.js` the second boss: rig, attacks, severed tentacles (`ROUNDS`, `RAYS`, `GRAB` tuning tables).
  `sight.js` line of sight for the grapple.
  `dusk.js` time of day: the sun sinks from round to round (`DUSK` and `LOOK` tuning tables).
  `skins.js` what the buildings are made of and their colours (`SKINS`, `GLASS` tuning tables), `ads.js` billboards and signs (`ADS` tuning table; the adverts are lists at the top).
  `metal.js` the mech's metal and what it reflects (`METAL` tuning table).
  `flame.js` the mech's thruster flames (`FLAME` tuning table).
  `hide.js` Gravemaw's rock, hide, lava and glass spikes (`HIDE` tuning table).
  `heli.js` news and army helicopters, `impact.js` and `ragdoll.js` the titan's arm hit and the mech knocked limp, `jaw.js` the titan's mouth.
- `assets/audio/` recorded hits; every other sound is synthesised in `audio.js`. Original recordings (`*.wav`) stay out of the repo.
- `assets/` packed models and textures. `lib/three.js` bundled Three.js. No build step.
- `tools/blender/` scripts that build the models (Blender 5.2, headless); `tools/pack.mjs` compresses the results.
- `tools/skins.mjs` packs the wall scans into `assets/tex/skins.webp`.
- `tools/titan-ao.mjs` measures Gravemaw's creases into `assets/titan_ao.bin`. Rerun it after rebuilding `titan.glb`: `node tools/titan-ao.mjs`.
- `tools/check-layout.mjs` checks many seeds for overlaps and buildings on roads or in water: `node tools/check-layout.mjs 300`.
- `CREDITS.md` asset sources and licences. `docs/design.md` the design.

## Phones
`src/device.js` detects touch devices: they get on-screen controls (`src/touch.js`) and a lighter renderer with the small textures in `assets/tex/m/`.
After changing a texture that has a small copy, remake it: `cwebp -q 80 -resize W H assets/tex/X.webp -o assets/tex/m/X.webp`.
Test on a computer with `?touch` (add `&full` for full graphics) or `?lite`. `?extras=1` or `?extras=0` turns the searchlights' real light and the scanned building walls on or off (phones have them off).
**Settings for phones are all in `src/mobile.js`**: easier rules, aim help and graphics.

## Hosting
The playtest shim and splash scripts in `<head>` must stay. Progress is reported with `window.Playtest?.progress(round, label)`.
