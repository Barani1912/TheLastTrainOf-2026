export const LOOP_LEN = 320;
export const HALF_LOOP = LOOP_LEN / 2;
export const VIADUCT_START = 96;
export const VIADUCT_END = 176;

const TAU = Math.PI * 2;
const K = TAU / LOOP_LEN;

export function wrapZ(value: number): number {
  return ((((value + HALF_LOOP) % LOOP_LEN) + LOOP_LEN) % LOOP_LEN) - HALF_LOOP;
}

export function wrapU(value: number): number {
  return ((value % LOOP_LEN) + LOOP_LEN) % LOOP_LEN;
}

export function trackX(u: number): number {
  const a = u * K;
  return 9.5 * Math.sin(a) + 3.2 * Math.sin(a * 2 + 0.55);
}

export function trackSlope(u: number): number {
  const a = u * K;
  return 9.5 * K * Math.cos(a) + 6.4 * K * Math.cos(a * 2 + 0.55);
}

export function trackAngle(u: number): number {
  return Math.atan2(trackSlope(u), 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function gorgeFactor(u: number): number {
  const w = wrapU(u);
  const enter = smoothstep(VIADUCT_START - 10, VIADUCT_START + 8, w);
  const exit = 1 - smoothstep(VIADUCT_END - 8, VIADUCT_END + 10, w);
  return Math.min(enter, exit);
}

export function isOnViaduct(u: number): boolean {
  const w = wrapU(u);
  return w >= VIADUCT_START && w <= VIADUCT_END;
}

export function terrainHeight(u: number, worldX: number, isCoast = false): number {
  const cx = trackX(u);
  const dx = worldX - cx;
  const absDx = Math.abs(dx);
  const gorge = gorgeFactor(u);

  if (isCoast && dx < -3.6) {
    const drop = smoothstep(3.6, 15, -dx);
    const cliffNoise = Math.sin(u * K * 6) * 0.45 + Math.cos(u * K * 11) * 0.25;
    return -0.25 - drop * (4.2 + cliffNoise * (1 - drop)) - gorge * 1.4;
  }

  const a = u * K;
  const hillStart = dx < 0 ? 7.6 : 4.2;
  const hillEnd = dx < 0 ? 22 : 17;
  const hillMask = smoothstep(hillStart, hillEnd, absDx);
  const undulation =
    2.4 * Math.sin(a * 3 + dx * 0.055) +
    1.7 * Math.cos(a * 5 - dx * 0.04) +
    0.9 * Math.sin(a * 9 + dx * 0.11);
  const rise = Math.pow(Math.min(absDx / 45, 1.35), 1.25) * 6.5;
  const hills = hillMask * (1.2 + rise + undulation);

  // Carve a dramatic river/valley gorge under the viaduct.
  const gorgeValley = gorge * (7.2 - smoothstep(14, 54, absDx) * 4.2);

  return hills - gorgeValley - 0.12;
}
