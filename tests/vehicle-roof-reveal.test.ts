import {expect,test} from 'vitest';
import {roofObscuresVehicle,vehicleRoofView} from '../src/config/vehicleRoofReveal';
import {generate,sites} from '../src/engine/region';
import {cameraRatio} from '../src/config/cameraView';
import type {VehicleStyle} from '../src/config/offroad';
const roof={x:-36.5,z:53.5,halfW:10.7,halfD:10.7,height:22.4,peak:.7};
test('real eight-storey site clips western travelling sedan edge before center-only cutaway',()=>{
 generate('dawn');
 const site=sites.find(s=>s.x===roof.x&&s.z===roof.z)!;
 expect(site).toMatchObject({radius:10,floors:8,kind:16});
 for(const x of [-49,-48.5,-48,-47.5]){
  const z=25.35,dx=Math.abs(x-site.x),dz=z-site.z;
  const previous=dx<site.radius+1&&dz<0&&-dz<site.radius+2.75*site.floors+2;
  expect(previous).toBe(false);
  expect(roofObscuresVehicle(vehicleRoofView({x,z,angle:-Math.PI/2,style:'sedan'},0),roof)).toBe(true);
 }
 expect(roofObscuresVehicle(vehicleRoofView({x:-55,z:25.35,angle:-Math.PI/2,style:'sedan'},0),roof)).toBe(false);
 expect(roofObscuresVehicle(vehicleRoofView({x:-48.5,z:25.35,angle:0,style:'sedan'},0),roof)).toBe(false);
 expect(roofObscuresVehicle(vehicleRoofView({x:-48,z:25.35,angle:-Math.PI/2,style:'sedan'},25),roof)).toBe(false);
});
test('projected roof SAT matches independent polygon clipping across orientations, styles and slopes',()=>{
 let count=0;
 function polygonOverlap(poly:number[][],l:number,r:number,b:number,t:number){
  for(const [axis,k,sign] of [[0,l,1],[0,r,-1],[1,b,1],[1,t,-1]]){
   const next:number[][]=[];for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],pin=(p[axis]-k)*sign>0,qin=(q[axis]-k)*sign>0;
    if(pin)next.push(p);if(pin!==qin){const f=(k-p[axis])/(q[axis]-p[axis]);next.push([p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f]);}
   }poly=next;if(!poly.length)return false;
  }
  return Math.abs(poly.reduce((n,p,i)=>n+p[0]*poly[(i+1)%poly.length][1]-p[1]*poly[(i+1)%poly.length][0],0))>1e-8;
 }
 for(const style of ['sedan','pickup','van'] as VehicleStyle[])for(const base of [-.5,0,2,7])for(let n=0;n<16;n++)for(let ix=-6;ix<7;ix++)for(let iz=-8;iz<9;iz++){
  const v=vehicleRoofView({x:ix*.713,z:iz*.621-4.1,angle:n*Math.PI/8,style},base),a=v.hull;
  const r={x:.17,z:.21,halfW:2.1,halfD:1.55,height:5.4,peak:.31};
  const c=Math.cos(a.angle),s=Math.sin(a.angle),poly=[[-a.halfW,-a.halfD],[a.halfW,-a.halfD],[a.halfW,a.halfD],[-a.halfW,a.halfD]].map(([x,z])=>[a.x+x*c+z*s,a.z-x*s+z*c]);
  const expected=a.z<r.z&&r.height+r.peak>base+.45&&polygonOverlap(poly,r.x-r.halfW,r.x+r.halfW,r.z-r.halfD-(r.height+r.peak-base-.45)*cameraRatio,r.z+r.halfD-(r.height-base-v.top)*cameraRatio);
  expect(roofObscuresVehicle(v,r)).toBe(expected);count++;
 }
 expect(count).toBe(42432);
});
