# Mecha Pirate: design

Two boss fights, back to back, in a browser. You fly an 18 m pirate mech, the *Black Marlin*,
against GRAVEMAW, an 800 m titan walking through an island city at sunset (1:44 scale; `K` in `src/util.js`).

## Fight
Three rounds. Each round has two stages:

1. **Ranged: break the ward.** The titan is shielded by glowing critical points. Fly, dodge,
   and shoot them with the autocannon and lock-on missiles. Each one destroyed drains the
   ward; when all are gone the ward collapses and the titan is down for 16 s, plus 2.8 s for each wound closed (`WOUND` in `src/main.js`).
2. **Close-up: cut the core.** Wounds open on its body for a limited time. Grapple on and slash for
   heavy damage. The titan shakes and pulses to throw you off.

If time runs out, the ward returns with fewer points. Clearing a round's health raises the ward
again with more points and new attacks. The last cut happens at the chest core.

Titan attacks: arm sweep, ground slam with shockwave, homing magma volley, mouth beam, body pulse.
Every attack has a readable wind-up. Buildings in its way collapse.

## Second boss: DREADTIDE
When Gravemaw dies, a giant cephalopod drags the body under and rises through the same crater. Armour is refilled. `src/kraken.js`; tuning in `ROUNDS`, `RAYS` and `GRAB`.
- **Ranged:** the wardstones sit on its tentacles. Breaking one severs that tentacle. When all are gone the head drops and wounds open, cut in the same stance as on Gravemaw. Tentacles grow back when the ward returns.
- **Slam and sweep:** from any side, including the tentacles behind it. The HUD lights up the striking tentacle, points an arc at it, rings where a slam lands and shows which way a sweep travels (`threats` in `src/kraken.js`).
- **Beams:** 3, 4, then 5 raised tentacles each fire a thin beam that chases the mech at its normal flying speed. A dodge roll makes them all lose track for 0.7 s; a boost outruns them. Weaker than Gravemaw's; their total damage per second is capped.
- **Grab (from round 2):** a tentacle chases the mech. Boost away, or mash roll or boost to break free.
- **Ink (from round 2):** a huge cloud sprayed where the mech is heading. It hangs there about 8 s; inside it the view is almost black. Tuning: `INK`.
- `?boss=2` starts at this fight. The model loads in the background a few seconds after the start.

## Island
The city fills an island, new on every page load and kept for retries. All tuning is in `PLAN` in `src/layout.js`.
- **Coast:** irregular shoreline about 1.55 to 1.85 km from the centre, with beaches, harbour quays and piers. The player can fly 60 m past it.
- **Roads:** one clear boulevard from the player's start to the titan, four or five avenues at mixed angles, then uneven side streets. A coast road rings the city.
- **Blocks:** each block is split into lots that face their own streets, about ten buildings on average. Towers cluster around the crater; a few blocks are parks.
- Towers stay away from the approach so the opening shot is clear.

## Controls
Mouse aim, WASD fly, Space nitrous (own tank, refills over time), Shift/C up and down, Q/E roll left/right, LMB cannon (slash when attached),
RMB missiles, R grapple / release, F slash, Tab focus target, Esc pause. Gamepad supported.

## Tech
Static site, Three.js vendored, ES modules, no build step. Models and textures are made by the
scripts in `tools/blender` (Blender 5.2, headless) with CC0 Poly Haven scans as source material.
Target 60 fps at 1080p on a recent laptop; quality scales down automatically.

**Building skins** (`src/skins.js`): each building wears one of five scanned walls (plaster, brick, glazed tile, metal panel, precast concrete) in its own
paint, with its own window tint. Low blocks lean to plaster, brick and tile; towers to panel and concrete. Paint goes over the modelled light and dark
parts, so trims still show. Tile and metal shine; the bumps fade out past 300 m. Low blocks also get floor bands and lit shops at street level.
The same seed always gives the same colours. Tuning: `SKINS`, `GLASS`.

**Extras** (`extras` in `src/mobile.js` for phones): one switch for the searchlights' real light and the scanned walls. On for computers, off for phones, where the
beams still show and buildings keep their paint, windows, shops and adverts. `?extras=1` or `?extras=0` overrides it.

**Adverts** (`src/ads.js`): video walls on towers, billboards on roofs and walls, neon signs over the streets, 32 designs for made-up companies.
They are placed only on flat, visible faces, brighten at dusk, and fall with their building. All of them are one draw call. Tuning: `ADS`.

**Thruster flames** (`src/flame.js`): ragged tongues of fire, yellow while cruising and blue on boost, that bend back with the wind of flying.
Small while cruising, several times longer and wider on boost, with a burst on the first kick. Tuning: `FLAME`.

**Mech metal** (`src/metal.js`): the baked maps say what each part is made of; the shader turns that into bare polished steel,
clear-coated pearl paint, gunmetal, candy red or gold, with brushed grain, smudges and slightly uneven plates. Small white trim and
45% of the large white plates are bare steel, the same on the left and right. At load the city and sky are photographed once for the metal to
reflect, with soft light panels seen only in the reflections. Phones skip the clear coat. Tuning: `METAL`.

**Gravemaw's skin** (`src/hide.js`): cracked basalt on the back, shoulders, chest, brow, forearms and shins; wet hide on the throat, belly and
joints; volcanic glass spikes that reflect the city. Folds are darkened from a measured map (`assets/titan_ao.bin`). Orange lava fills
the cracks and gets hotter each round. It flares where the next blow comes from: the striking arm, the back before a volley, the mouth before the beam.
Orange is his; purple always means the ward. A cool edge light lifts his shadowed side. Tuning: `HIDE`.

**Sinking sun** (`src/dusk.js`): golden hour in round 1, a low red sun in round 2, dusk in round 3 and for all of Dreadtide. One number, 0 to 1,
drives the sun, sky, haze, shadows, reflections, exposure and how many windows are lit; the sky glides to each new stage. At dusk the boss lights
the streets: Gravemaw orange, Dreadtide blue-green. A retry jumps to that round's time. Tuning: `DUSK`, `LOOK`.

## Abilities
- **Nitrous (Space):** tap for a kick, hold to burn at triple speed. Refills over time. Tuning: `NOS` in `src/main.js`.
- **1 Broadside:** 12 explosive shells, spent after 1000 m (`ABIL.broadside.range`).
  **2 Mirror Tide:** 2.8 s shield that blocks damage and sends magma back.
- Cooldowns and numbers: `ABIL` in `src/abilities.js`.
- **Wounds:** Dreadtide always has one on its underside (`wUnder`), in every round. Gravemaw's are on the chest, shoulders and back. Tuning: `WOUNDS` in `src/main.js`.
- **Cutting stance:** at a wound the mech plants both feet on the titan's skin, whichever way that skin faces (sideways on the chest, upside down under the shoulders), legs spread wide. The cannon stows on its back and both hands swing the sword: two side cuts, then an overhead. The camera moves to the side to show it, and the wound glow dims while the mech stands on it.
- **Critical cuts:** at a wound a green rectangle moves in to the mech and back out. Pressing cut as it crosses the lit frame lands a 190 damage overhead cut (plain cuts do 42 to 74), and the frame changes size. Each way takes 1.9 s in round 1, 1.55 s in round 2 and 1.25 s in round 3. A badly timed press turns it red and locks it for 0.7 s. Holding the button cuts as before. Tuning: `CRIT` in `src/main.js`.
- **Searchlights:** every helicopter's beam roams over the boss, or follows the mech, and grows stronger as night falls. Four of them really light what they hit, where extras are on. Tuning: `LAMP` in `src/heli.js`.
- **Helicopter gunfire:** the army helicopters fire about a second of tracers (14 to 22 rounds) at the boss, then hold for 4 to 8 seconds. Only for show: it hurts nothing. Tuning: `GUNS` in `src/heli.js`.
- **Grapple range:** 350 m to a wound or a helicopter, 300 m to a building; fired past that, the claw reaches the end of its chain and snaps back. A hooked helicopter and the mech haul each other in, meet halfway, and it is let go unharmed. Tuning: `GRAPPLE` in `src/main.js`.
- **Mixing it up:** every phase has 2 or 3 purple wardstones for guns and 1 red one for the sword (2 + 1, then 3 + 1).
- **Red wardstone:** guns, missiles and Broadside do nothing to it. Two cuts break it. The claw hooks it from up to 450 m and the mech hangs on beside it to cut; roll, boost or grapple lets go, and a hard hit knocks it off. It can still be cut while flying past within 42 m; near it the fire button cuts. Tuning: `RED`.
- **Radioactive ward (switched off for now: `RAD.on` in `src/main.js`, or add `?aura` to the address to try it):** while the ward is up, being within 30 m of the boss does 3 damage a second, climbing to 17 after 5 s. The dose takes 18 s to wear off, so each visit in a row costs more. A TOO CLOSE warning shows while it burns. Tuning: `RAD`.
- **Running:** with its soles within 5 m of the ground or a building, the mech lands and runs on it, whichever way it faces. The hips and chest twist against each other, the gun arm pumps and the sword trails low behind. Steering into a wall runs up it and over the roof. It never runs on the boss: finding the skin every frame cost too much. Boost, roll, grapple, Up or steering away takes off. Tuning: `RUN` in `src/main.js`; the gait is `Mech.gait`.
- **Shield and armour:** 50 each. Damage drains the shield first and the rest goes through to the armour. After 4 s without a hit the shield refills at 2.5 a second, so 20 s from empty; armour only comes back from crates, broken wards and new rounds. Tuning: `VITAL` in `src/health.js`.
- **Repair crates:** 3 lie in the streets, spread round the island, each giving back 25 armour. A fresh set lands every round and on a retry. A crate stays put if the armour is already full. Tuning: `PACK` in `src/health.js`.
- **Critical armour:** with shield and armour together under 20, a siren sounds and the screen edge pulses red.
- **Grapple cooldown:** 2 s after the chain comes off (1 s in god mode), only while the ward is up. None while wounds are open. `GRAPPLE.cool`.
- **Hooking the boss (experiment):** while the ward is up the claw bites any spot on the boss within 450 m and stays in it as the limb moves. It pulls at up to 420 m/s without using boost; steering bends the path. On arrival the mech springs off the skin, and it keeps most of its speed for about a second, also when let go early. Tuning: `SWING`.
- **On phones** (`src/mobile.js`): no red wardstone, so guns and missiles break the whole ward, and any wound within grapple range can be hooked without a clear line. The grapple has no cooldown.
- **Line of sight:** the claw flies a straight line from the mech, so the boss's body, its tentacles and buildings block it (`src/sight.js`, exact against the skinned mesh). A blocked wound shows red with BLOCKED.
- **Ward blast:** when the last wardstone breaks, a purple blast sweeps outwards and burns up every rock in the air.
- **Missile range:** they lock only onto targets within 500 m, and a lock is lost past that. Tuning: `MISSILE` in `src/main.js`.
- **Cannon range:** full damage inside 400 m, falling to 40% at 800 m, nothing beyond. Tuning: `GUN` in `src/main.js`.
