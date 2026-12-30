// Everything that is different on phones and tablets, in one place. Change a value, save, reload.
// On a computer, add ?touch to the address to play by these settings (?touch&full keeps the full graphics).
export const MOBILE = {
  // Rules
  redWardstone: false, // true: one wardstone each round is red and can only be cut with the sword. false: guns and missiles break them all
  woundLineOfSight: false, // true: the grapple needs a clear line to a wound. false: any wound in range can be hooked, through the boss and buildings too
  grappleCooldown: 0, // seconds between grapples while the ward is up (computer: 2)

  // Aim help. Bigger is easier
  aimAt: .085, // how far off target the guns still pick up a wardstone or wound (computer: .05)
  aimSnap: .05, // how close to the middle the shots go straight to it (computer: .012)
  aimGrapple: .16, // the same for hooking helicopters and buildings (computer: .1)
  lookSpeed: .0062, // how fast the view turns under the thumb

  // Graphics. Lower is faster
  extras: false, // searchlights that light up the boss, and scanned walls on the buildings
  sharpness: 1.4, // most pixels drawn per screen point (computer: 1.5)
  shadows: 1536, // shadow map size (computer: 4096)
  cars: 2200, // cars in the streets (computer: 4200)
  adverts: .6, // share of the billboards and signs (computer: 1)
};
