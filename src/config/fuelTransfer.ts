import {vehicleSpec,type VehicleStyle} from "./offroad";

export const fuelReserveLimit = 60;
// A sealed item always contains the same amount, regardless of the tank.
// Existing saves retain their item count and their separately saved loose liters.
export const fuelCanisterLiters = 30;
const unit=(n:number)=>Math.min(1,Math.max(0,n));
export const tankLiters=(capacity:number,percent:number)=>capacity*unit(percent/100);
export const tankPercent=(capacity:number,liters:number)=>100*unit(liters/capacity);
export function spendFuel(capacity:number,percent:number,liters:number){
  const before=Math.max(0,Math.min(100,percent));
  // Preserve exactly the stored level for a stopped/flooded engine, and
  // never allow conversion round-off to add fuel on a running tick.
  if(liters<=0)return before;
  return Math.min(before,tankPercent(capacity,tankLiters(capacity,before)-liters));
}
export const dryRoadPercentPerMeter=(style?:VehicleStyle)=>{
  const spec=vehicleSpec(style);
  return spec.litersPerKm*.1/spec.liters;
};
export type FuelUse = {
  meters:number; seconds:number; throttle:number;
  mud?:number; water?:number; broken?:number; grade?:number;
  engineDamage?:number; stalled?:boolean;
};
/** Actual path distance plus running engine effort, all in liters.
 * No mission-dependent fuel multipliers, and a stopped flooded engine is off.
 */
export function drivingFuelLiters(style:VehicleStyle|undefined,p:FuelUse){
  if(p.stalled) return 0;
  const spec=vehicleSpec(style),steps=Math.max(0,p.seconds),throttle=unit(Math.abs(p.throttle));
  const mud=unit(p.mud??0),water=unit(p.water??0),rough=unit(p.broken??0),
    climb=Math.min(1,Math.max(0,(p.grade??0)*2)),
    damage=unit(p.engineDamage??0);
  const load=1+mud*1.35+water*.9+rough*.25+climb*.7+damage*.55;
  // Engine still consumes fuel if the wheels spin in place; when it coasts
  // with no accelerator the moving component is reduced, not eliminated.
  const distance=spec.litersPerKm*Math.max(0,p.meters)/1000*load*(.52+.48*throttle);
  const running=spec.idleLitersHour/3600*steps*(1+throttle*(.45+mud*2.7+water*.85+damage*.35));
  return distance+running;
}
export function transferFuel(capacity:number,tank:number,reserve:number,canisters:number) {
  const full=tankLiters(capacity,tank),stock=Math.min(fuelReserveLimit,Math.max(0,reserve));
  const missing=capacity-full;
  const fromStock=Math.min(missing,stock);
  let available=stock-fromStock,amount=fromStock,open=0;
  if(missing-fromStock>=.05&&canisters>0) {
    const used=Math.min(missing-fromStock,fuelCanisterLiters);
    amount+=used;available+=fuelCanisterLiters-used;open=1;
  }
  if(amount<.05)return {amount:0,tankPercent:tankPercent(capacity,full),reserve:stock,canisters};
  return {amount,tankPercent:tankPercent(capacity,full+amount),reserve:available,canisters:canisters-open};
}

/** One indexed marker per partially siphoned static wreck; the old exhausted
 * marker still takes precedence. Tenths of a liter match the inventory UI.
 */
const remainingKey=(id:string,tenths:number)=>id+":remaining:"+tenths;
export function wreckFuelRemaining(marks:ReadonlySet<string>,id:string,original:number) {
  if(marks.has(id))return 0;
  for(let n=1;n<Math.round(original*10);n++)
    if(marks.has(remainingKey(id,n)))return n/10;
  return original;
}
export function recordWreckFuel(marks:Set<string>,id:string,before:number,amount:number) {
  marks.delete(remainingKey(id,Math.round(before*10)));
  const next=Math.max(0,Math.round((before-amount)*10));
  if(next===0)marks.add(id);else marks.add(remainingKey(id,next));
}

/** Minimum dispatch fuel (not a free full tank). Budget 45% of terrain
 * load, cruising at 12 m/s, 2.25x margin and three reserve liters.
 * A working car with more fuel keeps what it already has.
 */
export function routeFuelMinimumLiters(style:VehicleStyle|undefined,meters:number) {
  const size=vehicleSpec(style).liters,m=Math.max(0,meters);
  const projected=drivingFuelLiters(style,{meters:m,seconds:m/12,throttle:1,mud:.45,broken:.15,grade:.05});
  return Math.min(size,Math.max(8,projected*2.25+3));
}
