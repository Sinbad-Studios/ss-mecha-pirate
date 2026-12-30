// Key light direction (unit vector). The boulevard, the opening shot and the lighting all share it.
const x = Math.cos(.658), y = Math.tan(.24), z = Math.sin(.658), l = Math.hypot(x, y, z);
export const SUN = { x: x / l, y: y / l, z: z / l };
