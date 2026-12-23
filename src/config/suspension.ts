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

/** Vehicle art and suspension share one hub radius. An intact wheel is rigidly
 * attached in chassis X/Z; the only allowed displacement is spring travel.
 * A wheel over a cliff may hang in air, but it never leaves its axle. */
export const nominalHubHeight = .43;
export const tireRadius = .3415;
export const springDroop = .24;
export const springCompression = .22;

export function attachedWheel(
  car: {x:number;z:number;angle:number},
  fit: {y:number;pitch:number;roll:number},
  side:number, axle:number, dent:number, groundAt:(x:number,z:number)=>number,
  lift:number,
){
  const inset=side*(1-clamp(dent,0,1)*.24);
  const local=chassisLocal(inset,nominalHubHeight,axle,fit.pitch,fit.roll);
  const c=Math.cos(car.angle),s=Math.sin(car.angle);
  const x=car.x+local.x*c+local.z*s,z=car.z-local.x*s+local.z*c;
  const ground=groundAt(x,z),mountY=fit.y+local.y;
  // Sample the transformed attachment instead of the original flat wheel
  // position. The spring cannot extend indefinitely to follow a cliff or
  // compress through the fender when hull interpolation lags behind terrain.
  const contactY=ground+tireRadius+lift;
  const travel=clamp(contactY-mountY,-springDroop,springCompression);
  return {x,z,y:mountY+travel,mountY,ground,travel,
    grounded:Math.abs(contactY-mountY-travel)<.001};
}
