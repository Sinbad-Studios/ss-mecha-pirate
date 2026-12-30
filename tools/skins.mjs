// Pack wall scans into assets/tex/skins.webp: one row per scan, three grey squares across (normal x, normal y, brightness).
// node tools/skins.mjs <folder with <name>_diff.jpg and <name>_nor_gl.jpg>  (needs sharp). Keep the order in step with LAYERS in src/skins.js.
import sharp from 'sharp';
const NAMES = ['painted_plaster_wall', 'large_red_bricks', 'long_white_tiles', 'concrete_tile_facade', 'concrete_panels'], N = 512, dir = process.argv[2], out = Buffer.alloc(N * 3 * N * NAMES.length);
for (const [k, name] of NAMES.entries()) {
  const read = m => sharp(`${dir}/${name}_${m}.jpg`).resize(N, N).removeAlpha().raw().toBuffer(), d = await read('diff'), n = await read('nor_gl'), l = new Float32Array(N * N); let sum = 0;
  for (let i = 0; i < N * N; i++) sum += l[i] = d[i * 3] * .3 + d[i * 3 + 1] * .59 + d[i * 3 + 2] * .11;
  const mean = sum / (N * N); // brightness is stored relative to the scan's own average, so any paint can go on top
  for (let i = 0; i < N * N; i++) { const x = i % N, o = (k * N + (i / N | 0)) * N * 3 + x; out[o] = n[i * 3]; out[o + N] = n[i * 3 + 1]; out[o + N * 2] = Math.min(255, l[i] / mean * 128); }
}
await sharp(out, { raw: { width: N * 3, height: N * NAMES.length, channels: 1 } }).webp({ quality: 82 }).toFile('assets/tex/skins.webp');
