import {expect,test} from 'vitest';
import {vegetationGroundSampler,drapeGroundCard,standingRootOffsets} from '../src/engine/groundDrape';
import {generate,groundCorner,heights,cell,excavated,shore,townDistrictAt,elevation} from '../src/engine/region';
import {buildRoadCuts,clearRoadCuts,roadCutAt} from '../src/engine/roadCutGrid';
import {clearTireTracks,pressTireTrace,tireTrackDepth} from '../src/engine/tireTracks';
import {ruts,rutKey} from '../src/engine/ruts';
import {seedKey} from '../src/engine/scenery';
test('drape sampler follows actual negative-coordinate terrain diagonals, rut, excavation, cuts and tire depth',()=>{
 generate('dawn');heights.clear();excavated.clear();ruts.clear();clearRoadCuts();clearTireTracks();
 const d=townDistrictAt(-140,-75)!;
 expect(buildRoadCuts('-5,-3',seedKey('dawn'),d,{x0:-160,z0:-96,x1:-128,z1:-64},shore,()=>false).size).toBeGreaterThan(0);
 for(let x=-164;x<=-125;x++)for(let z=-100;z<=-61;z++){heights.set(cell(x,z),Math.sin(x*.31)*3+Math.cos(z*.173)*2);if((x+z)%3===0)ruts.set(rutKey(x,z),.12);if((x+z)%5===0)excavated.set(cell(x,z),.24);}
 for(let i=0;i<32;i++)pressTireTrace(-159.75+i*.5,-78.25,{road:true,moisture:.8,load:1.2,slip:.25,distance:.2,dt:.02,broken:.5});
 let reads=0,n=0,max=0,cuts=0,tracks=0;const ground=vegetationGroundSampler((x,z)=>{reads++;return groundCorner(x,z);},(x,z)=>roadCutAt(x,z)+tireTrackDepth(x,z));
 try{for(let x=-164;x<=-126;x++)for(let z=-100;z<=-62;z++)for(const [u,v] of [[0,0],[.5,0],[0,.5],[.25,.25],[.5,.5],[.9,.9],[.125,.75],[.999999,.000001]]){
  const a=x+u,b=z+v;max=Math.max(max,Math.abs(ground(a,b)-(elevation(a,b)-.025)));n++;cuts+=Number(roadCutAt(a,b)>0);tracks+=Number(tireTrackDepth(a,b)>0);
 }expect(n).toBe(12168);expect(max).toBeLessThan(1e-12);expect(cuts).toBeGreaterThan(0);expect(tracks).toBeGreaterThan(0);expect(reads).toBeLessThan(n/4);
 }finally{heights.clear();excavated.clear();ruts.clear();clearRoadCuts();clearTireTracks();}
},30000);
test('a draped quad follows a planar slope with same footprint and stable upward normals',()=>{
 for(let n=0;n<100;n++){const angle=n*Math.PI/50;const p={x:-3.2,z:5.7,width:1.6,height:1.45,rotation:angle,tilt:.06,drape:.065};const ground=(x:number,z:number)=>.4*x-.21*z+1;
  const d=drapeGroundCard(p,ground);expect(d.vertices).toHaveLength(4);for(const [x,y,z] of d.vertices)expect(y-ground(x,z)).toBeGreaterThan(.018);expect(d.normal.y).toBeGreaterThan(.7);expect(Math.hypot(d.normal.x,d.normal.y,d.normal.z)).toBeCloseTo(1,10);
 }
});
test('bounded numeric corner cache has exact parity outside its chunk halo and across negative seams',()=>{
 let reads=0;const corner=(x:number,z:number)=>Math.sin(x*.27)+Math.cos(z*.13),groove=(x:number,z:number)=>.01*Math.sin(x*z);
 const bounded=vegetationGroundSampler((x,z)=>{reads++;return corner(x,z);},groove,{x0:-64,z0:-32}),unbounded=vegetationGroundSampler(corner,groove);
 for(let x=-68;x<=-28;x++)for(let z=-36;z<=4;z++)for(const [u,v] of [[0,0],[.5,.5],[.25,.75],[.99999,.00001]])expect(bounded(x+u,z+v)).toBe(unbounded(x+u,z+v));
 expect(reads).toBeLessThan(2000);
});

test('standing roots track a slope at three shared samples while preserving blade extension',()=>{
 for(const tile of [2,3,8])for(const height of [.25,.52,1.9])for(let n=0;n<40;n++){
  const p={x:-3.2,z:5.7,y:2.1,width:.85,height,rotation:n*Math.PI/20,tilt:1.32,tile};
  const slope=(x:number,z:number)=>.4*x-.21*z+1;let calls=0;
  const offsets=standingRootOffsets(p,(x,z)=>{calls++;return slope(x,z);});expect(calls).toBe(3);
  const a=Math.sin(p.rotation),b=Math.cos(p.rotation),u=p.width*.5,v=p.height*.5,along=Math.cos(p.tilt)*v,base=p.y-Math.sin(p.tilt)*v,tip=p.y+Math.sin(p.tilt)*v;
  const margin=Math.max(.012,Math.min(.10,height*(tile===8?.10:.045)));
  for(const side of [-1,0,1]){
   const x=p.x+along*a+side*u*b,z=p.z-along*b+side*u*a,off=offsets[0]*(1-side)*.5+offsets[1]*(1+side)*.5;
   expect(base+off-slope(x,z)).toBeCloseTo(-margin,10);
   expect((tip+off)-(base+off)).toBeCloseTo(tip-base,12);
  }
 }
});
test('standing root bridge across a small hollow is biased down without extra geometry',()=>{
 const p={x:0,z:0,y:.25,width:1,height:.5,rotation:0,tilt:Math.PI*.5,tile:2};
 const hollow=(x:number)=>Math.abs(x)*.15;
 const [a,b]=standingRootOffsets(p,hollow);
 expect(a).toBeCloseTo(b,12);expect((a+b)*.5-hollow(0)).toBeLessThanOrEqual(.018+1e-12);
 expect(a-hollow(-.5)).toBeGreaterThan(-.10);
});
