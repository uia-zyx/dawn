import {qualityProfiles} from "./qualityProfiles";
export type VehicleStyle = "sedan" | "pickup" | "van";
const styles = {
  sedan: { liters: 48, top: 25, power: 14, grip: 1, litersPerKm: .135, idleLitersHour: .9 },
  pickup: { liters: 68, top: 22, power: 15, grip: 1.22, litersPerKm: .185, idleLitersHour: 1.3 },
  van: { liters: 76, top: 20, power: 12, grip: .92, litersPerKm: .205, idleLitersHour: 1.5 },
} as const;
export const vehicleSpec = (style?: VehicleStyle) => styles[style ?? "sedan"];
const unit=(n:number)=>Math.max(0,Math.min(1,n));
/** Accumulated ground saturation: slow drainage after a weather front passes. */
export function groundWetnessStep(old:number,rain:number,storm:number,dt:number,profile=qualityProfiles.moisture) {
  const raining=unit(rain), target=raining>0.015 ? unit(raining*(.91+.09*storm)) : 0;
  const rate=target>old ? 1/profile.wetting : 1/profile.drain;
  return unit(target+(old-target)*Math.exp(-Math.max(0,dt)*rate));
}
export type Soil = { wet:boolean; edge:number; road:number; h:number; patch:number;
  surface?:string; cold?:number; campPath?:boolean };
export function mudDepth(t:Soil, moisture:number) {
  if (t.road < 4.2 || t.edge < 0 || t.h > 6 || (t.surface && t.surface!=="park")) return 0;
  const wash = Math.max(0, 1-t.edge/13), basin=Math.max(0,1-t.h/5);
  const drainage=.42+.58*basin, clay=unit(.49+t.patch*.61);
  const natural=(t.wet?.65:0)+wash*.28+t.patch*.17-.16;
  const rain=unit(moisture)*drainage*(.57+clay*.38);
  return unit((natural+rain)*(t.campPath?.65:1));
}
export type Bog = { sink:number; last:number; release:number; };
export function bogStep(old:Bog, depth:number, throttle:number, speed:number, grip:number, dt:number,profile=qualityProfiles.bog):Bog {
  const d=unit(depth), v=Math.abs(speed), traction=Math.max(.35,grip);
  const change = throttle !== 0 && old.last !== 0 && Math.sign(throttle)!==Math.sign(old.last);
  const rock=change && old.release<=.30 && v<2.8 && d>.45;
  // A spinning wheel digs down. At rest, a deep rut retains the vehicle;
  // actual motion or a fresh backing attempt helps climb out.
  const effort = d>.44 && throttle!==0 && v<5.4;
  const slip=unit(1-v/5.4);
  const gain = effort ? Math.max(0,d-.34)*(.43+slip*.54)/traction*profile.effort :
    d<.30 ? -.72 : v>2.2 ? -(.24+(1-d)*.27) : d>.65 ? -.018 : -.14;
  const release=rock ? 1.25 : Math.max(0,old.release-dt);
  return {
    sink: unit(old.sink+gain*dt*(release>.30&&gain>0?.16:1)-(rock?profile.relief:0)-(release>.30&&throttle&&v>.20?dt*.23:0)),
    last: throttle || old.last, release,
  };
}
export function tireSoil(depth:number,rut:number) {
  return depth>0 ? unit(depth+rut*1.35) : 0;
}
export function combineWheelSoil(depths:readonly number[]) {
  // All tires contribute: one wheel in a ditch hurts, two or four are worse.
  if (!depths.length) return 0;
  return unit(depths.reduce((sum,d)=>sum+d,0)/depths.length*.82+Math.max(...depths)*.18);
}
export function footingStep(sink:number, depth:number, moving:boolean, running:boolean, dt:number) {
  const change=depth>.61 && (running || !moving)
    ? (depth-.50)*(running?1.38:.48)
    : -(moving?.46:.66);
  return Math.min(1,Math.max(0,sink+change*dt));
}
