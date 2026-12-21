export type VehicleStyle = "sedan" | "pickup" | "van";
const styles = {
  sedan: { liters: 48, top: 25, power: 14, grip: 1 },
  pickup: { liters: 68, top: 22, power: 15, grip: 1.22 },
  van: { liters: 76, top: 20, power: 12, grip: .92 },
} as const;
export const vehicleSpec = (style?: VehicleStyle) => styles[style ?? "sedan"];
export function mudDepth(t: { wet:boolean; edge:number; road:number; h:number; patch:number; }, rain:number) {
  if (t.road < 4.2 || t.edge < 0 || t.h > 6) return 0;
  const wash = Math.max(0, 1-t.edge/13), basin=Math.max(0,1-t.h/4);
  return Math.min(1,Math.max(0,(t.wet?.60:0)+wash*.28 + rain*.44*basin + t.patch*.17-.16));
}
export type Bog = { sink:number; last:number; release:number; };
export function bogStep(old:Bog, depth:number, throttle:number, speed:number, grip:number, dt:number):Bog {
  const change = throttle !== 0 && old.last !== 0 && Math.sign(throttle)!==Math.sign(old.last);
  const effort = depth>.46 && throttle && Math.abs(speed)<5.4;
  const gain = effort ? Math.max(0,depth-.34)*(Math.abs(speed)<2.6?.66:.43)/grip
    : -(.22+(1-depth)*.29);
  return {
    sink: Math.min(1,Math.max(0,old.sink+gain*dt-(change?.32:0))),
    last: throttle || old.last,
    release: change ? 1.25 : Math.max(0,old.release-dt),
  };
}

export function footingStep(sink:number, depth:number, moving:boolean, running:boolean, dt:number) {
  const change=depth>.61 && (running || !moving)
    ? (depth-.50)*(running?1.38:.48)
    : -(moving?.46:.66);
  return Math.min(1,Math.max(0,sink+change*dt));
}
