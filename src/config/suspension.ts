/** Four support points in chassis-local coordinates: rear-left,
 * front-left, rear-right, front-right. Use the same positions for
 * traction, suspension and the rendered wheel hubs.
 */
export const tireSupports = [
  [-1, -1.3],
  [-1, 1.3],
  [1, -1.3],
  [1, 1.3],
] as const;
export type Supports = readonly [number, number, number, number];
const clamp = (x: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, x));
export const holeDepthScale = 0.24;
/** Physical depth of an eroded road depression, in metres. */
export function potholeDepth(severity: number) {
  return Math.min(holeDepthScale, Math.max(0, severity) * holeDepthScale);
}
export function fitSuspension(s: Supports) {
  const limits = s.map((x) => clamp(x, -1, 1));
  const [lr, lf, rr, rf] = limits;
  const average = (lr + lf + rr + rf) / 4;
  const roll = clamp(Math.atan((rr + rf - (lr + lf)) / 4), -0.34, 0.34);
  const pitch = clamp(-Math.atan((lf + rf - (lr + rr)) / 5.2), -0.31, 0.31);
  return { average, roll, pitch };
}
export function chassisLocal(
  x: number,
  y: number,
  z: number,
  pitch: number,
  roll: number,
) {
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  return {
    x: cr * x - sr * cp * y + sr * sp * z,
    y: sr * x + cr * cp * y - cr * sp * z,
    z: sp * y + cp * z,
  };
}
