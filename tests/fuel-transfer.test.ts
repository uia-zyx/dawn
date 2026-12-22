import {expect,test} from "vitest";
import {transferFuel, fuelReserveLimit, fuelCanisterLiters, tankLiters, spendFuel, drivingFuelLiters,dryRoadPercentPerMeter,wreckFuelRemaining,recordWreckFuel,routeFuelMinimumLiters} from "../src/config/fuelTransfer";
import {vehicleSpec,type VehicleStyle} from "../src/config/offroad";
import {balance} from "../src/config/balance";
import {expeditionFuelPerMeter} from "../src/config/expedition";

test("loose liters fill exact space without opening a sealed canister",()=>{
  const result=transferFuel(50,84,12,1);
  expect(result.amount).toBeCloseTo(8);
  expect(result.tankPercent).toBeCloseTo(100);
  expect(result.reserve).toBeCloseTo(4);
  expect(result.canisters).toBe(1);
});
test("fixed item capacity, opened canister remainders preserved",()=>{
  for(const style of ["sedan","pickup","van"] as const){
    const c=vehicleSpec(style).liters;
    const r=transferFuel(c,0,0,1);
    expect(r.amount).toBe(fuelCanisterLiters);
    expect(tankLiters(c,r.tankPercent)).toBeCloseTo(fuelCanisterLiters);
    expect(r.canisters).toBe(0);
    const small=transferFuel(c,99,0,1);
    expect(small.amount+small.reserve).toBeCloseTo(fuelCanisterLiters);
    expect(small.tankPercent).toBeCloseTo(100);
  }
  expect(transferFuel(50,100,2,1)).toEqual({amount:0,tankPercent:100,reserve:2,canisters:1});
});
test("conservation and compatibility of old loose liters and item counts",()=>{
  for(const style of ["sedan","pickup","van"] as const){
    const c=vehicleSpec(style).liters;
    for(let i=0;i<1000;i++){
      const pct=(i*17)%101,stock=(i*73%601)/10,cans=i%8;
      const a=transferFuel(c,pct,stock,cans);
      const old=tankLiters(c,pct)+stock+cans*fuelCanisterLiters;
      const next=tankLiters(c,a.tankPercent)+a.reserve+a.canisters*fuelCanisterLiters;
      expect(next).toBeCloseTo(old,8);
      expect(a.reserve).toBeLessThanOrEqual(fuelReserveLimit);
      expect(a.tankPercent).toBeGreaterThanOrEqual(pct-1e-10);
      expect(a.tankPercent).toBeLessThanOrEqual(100);
      expect(a.canisters).toBeGreaterThanOrEqual(0);
    }
  }
});
test("fuel use based on actual path, independent of campaign",()=>{
  expect(balance.fuelPerMeter).toBe(expeditionFuelPerMeter);
  expect(balance.fuelPerMeter).toBe(dryRoadPercentPerMeter("sedan"));
  const dry={meters:1000,seconds:60,throttle:1},mud={...dry,mud:.8};
  const use=(style:VehicleStyle,p:typeof dry)=>drivingFuelLiters(style,p);
  expect(use("van",dry)).toBeGreaterThan(use("pickup",dry));
  expect(use("pickup",dry)).toBeGreaterThan(use("sedan",dry));
  expect(drivingFuelLiters("sedan",mud)).toBeGreaterThan(use("sedan",dry)*1.6);
  expect(drivingFuelLiters("sedan",{...dry,stalled:true})).toBe(0);
  expect(drivingFuelLiters("sedan",{meters:0,seconds:60,throttle:1,mud:1})).toBeGreaterThan(.03);
  expect(spendFuel(48,100,0)).toBe(100);
  expect(spendFuel(48,1,1)).toBe(0);
});

test("partially siphoned static wreck balances survive saved collected markers",()=>{
  const id="fuel:wreck_17";
  const old=new Set<string>();
  expect(wreckFuelRemaining(old,id,11)).toBe(11);
  recordWreckFuel(old,id,11,3.8);
  const loaded=new Set(JSON.parse(JSON.stringify([...old])) as string[]);
  expect(wreckFuelRemaining(loaded,id,11)).toBeCloseTo(7.2);
  recordWreckFuel(loaded,id,7.2,5.1);
  expect(loaded.size).toBe(1);
  expect(wreckFuelRemaining(loaded,id,11)).toBeCloseTo(2.1);
  recordWreckFuel(loaded,id,2.1,2.1);
  expect(loaded).toEqual(new Set([id]));
  expect(wreckFuelRemaining(loaded,id,11)).toBe(0);
});

test("each expedition leg dispatches a conservative but finite fuel reserve",()=>{
  for(const style of ["sedan","pickup","van"] as const){
    const c=vehicleSpec(style).liters;
    for(let d=12000;d<=16000;d+=100){
      const budget=routeFuelMinimumLiters(style,d);
      const difficult=drivingFuelLiters(style,{meters:d,seconds:d/8,throttle:1,mud:.7,broken:.3,grade:.15});
      expect(budget).toBeGreaterThan(difficult);
      expect(budget).toBeLessThan(c*.7);
    }
    expect(routeFuelMinimumLiters(style,16000)).toBeGreaterThan(routeFuelMinimumLiters(style,12000));
  }
});
