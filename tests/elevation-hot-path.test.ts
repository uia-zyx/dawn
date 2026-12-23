import {expect,test} from "vitest";
import {cell,elevation,excavated,generate,heights,shore,townDistrictAt} from "../src/engine/region";
import {groundTriangle} from "../src/engine/groundProfile";
import {buildRoadCuts,clearRoadCuts,roadCutAt} from "../src/engine/roadCutGrid";
import {clearTireTracks,pressTireTrace,tireTrackDepth} from "../src/engine/tireTracks";
import {rutAt,ruts,rutKey} from "../src/engine/ruts";
import {seedKey} from "../src/engine/scenery";

// Exact pre-optimization implementation, kept only as an independent test
// oracle. Include nonempty rut, excavation, road-cut and tire-depth layers.
function oldRut(x:number,z:number){
  if(!ruts.size)return 0;
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
  const get=(a:number,b:number)=>ruts.get(rutKey(a,b))??0;
  return (1-v)*((1-u)*get(i,j)+u*get(i+1,j))+
    v*((1-u)*get(i,j+1)+u*get(i+1,j+1));
}
function oldCorner(x:number,z:number){const k=cell(x,z);return (heights.get(k)??0)-(excavated.get(k)??0)-oldRut(x,z);}
function oldElevation(x:number,z:number){const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
  return groundTriangle(oldCorner(a,b),oldCorner(a+1,b),oldCorner(a,b+1),oldCorner(a+1,b+1),u,v)-roadCutAt(x,z)-tireTrackDepth(x,z);}
function fixture(){
  generate("dawn");heights.clear();excavated.clear();ruts.clear();clearRoadCuts();clearTireTracks();
  // The actual ruined avenues from the road-cut regression. Terrain
  // corner values deliberately mix slopes, negative heights and absent
  // vertices so the exact lookup and interpolation cases are exercised.
  const d=townDistrictAt(-140,-75)!;
  const cuts=buildRoadCuts("-5,-3",seedKey("dawn"),d,{x0:-160,z0:-96,x1:-128,z1:-64},shore,()=>false);
  expect(cuts.size).toBeGreaterThan(0);
  for(let x=-181;x<=-105;x++)for(let z=-114;z<=-38;z++){
    const n=(x*13+z*109)%11;
    if(n===0)continue;
    heights.set(cell(x,z),Math.sin(x*.31)*3+Math.cos(z*.173)*2);
    if(n===-3)ruts.set(rutKey(x,z),.12);
    if(n===-5)excavated.set(cell(x,z),.24);
  }
  for(let i=0;i<32;i++)pressTireTrace(-159.75+i*.5,-78.25,{road:true,moisture:.8,load:1.2,slip:.25,distance:.2,dt:.02,broken:.5});
}
function clear(){heights.clear();excavated.clear();ruts.clear();clearRoadCuts();clearTireTracks();}

test("exact planar elevation and rut interpolation at vertices, edges, diagonal, negative chunk seams and tracked pavement",()=>{
  fixture();let count=0,maxError=0,maxRutError=0;
  try{
    for(let x=-181;x<=-106;x++)for(let z=-114;z<=-39;z++)for(const [u,v] of [[0,0],[.5,0],[0,.5],[.25,.25],[.5,.5],[.9,.9],[.125,.75],[.999999,.000001]]){
      const a=x+u,b=z+v;
      maxError=Math.max(maxError,Math.abs(elevation(a,b)-oldElevation(a,b)));
      maxRutError=Math.max(maxRutError,Math.abs(rutAt(a,b)-oldRut(a,b)));count++;
    }
    expect(count).toBe(46208);expect(maxError).toBe(0);expect(maxRutError).toBe(0);
  }finally{clear();}
},60_000);

test("contact-shadow 73×73 grids use only a contributing corner without changing any heights",()=>{
  fixture();try{
    const sums=(fn:typeof elevation)=>{let sum=0;for(let dx=0;dx<73;dx++)for(let dz=0;dz<73;dz++)sum+=fn(-179+dx,-112+dz);return sum;};
    expect(sums(elevation)).toBe(sums(oldElevation));
    // Performance is reported separately, never asserted as hardware FPS.
    if(process.env.DAWN_ELEVATION_BENCH){
      const time=(fn:typeof elevation)=>{let sum=0;const start=performance.now();for(let n=0;n<20;n++)sum+=sums(fn);return {ms:performance.now()-start,sum};};
      for(let i=0;i<2;i++){time(oldElevation);time(elevation);}
      const pairs=[];
      for(let i=0;i<5;i++){const a=i%2?time(elevation):time(oldElevation);const b=i%2?time(oldElevation):time(elevation);const old=i%2?b:a,next=i%2?a:b;expect(next.sum).toBe(old.sum);pairs.push({oldMs:old.ms,newMs:next.ms});}
      console.log("ELEVATION_BENCH",JSON.stringify({queriesEach:20*73*73,pairs}));
    }
  }finally{clear();}
},90_000);
