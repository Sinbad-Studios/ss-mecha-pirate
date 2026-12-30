// What are we running on? TOUCH turns on the on-screen controls, LITE the lighter renderer.
const Q = new URLSearchParams(location.search), mm = q => matchMedia(q).matches;
export const TOUCH = Q.has('touch') || (mm('(hover: none) and (pointer: coarse)') && !mm('(any-pointer: fine)'));
export const LITE = Q.has('lite') || (TOUCH && !Q.has('full'));
/** Textures that have a smaller copy in assets/tex/m (made with cwebp; see README). */
const SMALL = /^(heli_d|titan_.|kraken_.+|mech_(d|n|orm|e)|sky|asphalt_.|debris_[dn]|concrete_d|rock_.|b_.*_n)$/;
export const texUrl = k => `assets/tex/${LITE && SMALL.test(k) ? 'm/' : ''}${k}.webp`;
export const MAX_SCALE = LITE ? Math.min(devicePixelRatio || 1, 1.4) : Math.min(devicePixelRatio || 1, 1.5);
/** The costly looks, switched together: searchlights that really light what they hit (without them only the beams show) and scanned walls on the buildings (without them just paint and windows). `?extras=1` or `?extras=0` overrides it. */
const SHOW = { desktop: true, mobile: false };
export const EXTRAS = Q.has('extras') ? Q.get('extras') !== '0' : LITE ? SHOW.mobile : SHOW.desktop;
