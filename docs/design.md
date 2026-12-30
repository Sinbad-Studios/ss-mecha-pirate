# Mecha Pirate: design

One polished boss fight in a browser. You fly an 18 m pirate mech, the *Black Marlin*,
against GRAVEMAW, an 800 m titan walking through an island city at sunset (1:44 scale; `K` in `src/util.js`).

## Fight
Three rounds. Each round has two stages:

1. **Ranged: break the ward.** The titan is shielded by glowing critical points. Fly, dodge,
   and shoot them with the autocannon and lock-on missiles. Each one destroyed drains the
   ward; when all are gone the ward collapses and the titan staggers.
2. **Close-up: cut the core.** Wounds open on its body for a limited time. Grapple on and slash for
   heavy damage. The titan shakes and pulses to throw you off.

If time runs out, the ward returns with fewer points. Clearing a round's health raises the ward
again with more points and new attacks. The last cut happens at the chest core.

Titan attacks: arm sweep, ground slam with shockwave, homing magma volley, mouth beam, body pulse.
Every attack has a readable wind-up. Buildings in its way collapse.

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

## Abilities
- **Nitrous (Space):** tap for a kick, hold to burn at triple speed. Refills over time. Tuning: `NOS` in `src/main.js`.
- **1 Broadside:** 12 explosive shells. **2 Chain Bind:** cancels the attack and holds the titan 5 s; during a stagger it adds 4 s instead.
  **3 Mirror Tide:** 2.8 s shield that blocks damage and sends magma back.
- Cooldowns and numbers: `ABIL` in `src/abilities.js`.
- **Cutting stance:** at a wound the mech plants both feet on the titan's skin, whichever way that skin faces (sideways on the chest, upside down under the shoulders), legs spread wide. The cannon stows on its back and both hands swing the sword: two side cuts, then an overhead. The camera moves to the side to show it, and the wound glow dims while the mech stands on it.
- **Grapple range:** 350 m to a wound or a helicopter, 300 m to a building; fired past that, the claw reaches the end of its chain and snaps back. A hooked helicopter and the mech haul each other in, meet halfway, and it is let go unharmed. Tuning: `GRAPPLE` in `src/main.js`.
- **Ward blast:** when the last wardstone breaks, a purple blast sweeps outwards and burns up every rock in the air.
- **Cannon range:** full damage inside 400 m, falling to 40% at 800 m, nothing beyond. Tuning: `GUN` in `src/main.js`.
