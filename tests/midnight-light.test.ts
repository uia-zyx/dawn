import {expect,test} from 'vitest';
import {hourDistance,sunlightDirection,valleyLight} from '../src/config/valleyLight';
import {outdoorEnergy} from '../src/config/physicalLighting';
import {skyFaces} from '../src/config/skyRadiance';
const oldDirection=(hour:number)=>{
 const turn=(hour-6)*Math.PI/12,elevation=.17+.78*Math.max(0,Math.sin(turn));
 const azimuth=-1.05+2.10*Math.max(0,Math.min(1,(hour-6)/12)),planar=Math.cos(elevation);
 return {x:Math.sin(azimuth)*planar,y:-Math.sin(elevation),z:-Math.cos(azimuth)*planar};
};
const distance=(a:ReturnType<typeof sunlightDirection>,b:ReturnType<typeof sunlightDirection>)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('midnight moon key cannot flip across a 24-hour clock wrap, while existing dusk/dawn directions stay exact',()=>{
 const before=oldDirection(23.98),after=oldDirection(.02);
 expect(distance(before,after)).toBeGreaterThan(1.7);
 expect(outdoorEnergy(23.98,0,1).key).toBeGreaterThan(.16);
 expect(outdoorEnergy(.02,0,1).key).toBeGreaterThan(.16);
 expect(distance(sunlightDirection(23.98),sunlightDirection(.02))).toBeLessThan(.022);
 expect(sunlightDirection(24)).toEqual(sunlightDirection(0));
 expect(sunlightDirection(-.02)).toEqual(sunlightDirection(23.98));
 for(let tick=180;tick<=1260;tick++)expect(sunlightDirection(tick/60)).toEqual(oldDirection(tick/60));
 for(const h of [6.95,18.2,20.75,3.01])expect(sunlightDirection(h)).toEqual(oldDirection(h));
 let max=0;
 for(let i=0;i<1440;i++){
  const a=sunlightDirection(i/60),b=sunlightDirection((i+1)/60);max=Math.max(max,distance(a,b));
  expect(Math.hypot(a.x,a.y,a.z)).toBeCloseTo(1,12);expect(a.y).toBeLessThan(0);
 }
 expect(max).toBeLessThan(.01);
});
test('cyclic visual cache distance avoids spurious midnight refresh; both cubes are byte-identical in deep night',()=>{
 expect(hourDistance(23.98,.02)).toBeCloseTo(.04,12);
 expect(hourDistance(23.99,.01)).toBeCloseTo(.02,12);
 expect(hourDistance(23.99,.01)).toBeLessThan(.12);
 expect(hourDistance(23.98,.02)).toBeLessThan(.12);
 expect(hourDistance(23.98,.02)).toBeLessThan(.30);
 expect(hourDistance(.02,23.98)).toEqual(hourDistance(23.98,.02));
 expect(hourDistance(24,0)).toBe(0);
 expect(hourDistance(11.9,12.1)).toBeCloseTo(.2);
 expect(hourDistance(23.7,.1)).toBeGreaterThan(.30);
 expect(hourDistance(23,11)).toBe(12);
 expect(hourDistance(-100,0)).toBe(100);
 for(const cloud of [0,.5,1]){
  expect(valleyLight(23.98,cloud).dark).toBe(1);
  expect(valleyLight(.02,cloud).dark).toBe(1);
  expect(skyFaces(32,23.98,cloud)).toEqual(skyFaces(32,.02,cloud));
 }
});
