import {expect,test,vi} from "vitest";
import {world} from "../src/engine/state";
import type {Car} from "../src/engine/types";
import type {SoftParticle} from "../src/config/effectDesign";
const mock=vi.hoisted(()=>({ground:{road:0,surface:"asphalt" as string|undefined,edge:16,wet:false,h:0,patch:0,forest:0},water:0,inside:false,particles:[] as SoftParticle[],diagnostics:{emitted:0,skipped:0}}));
vi.mock("../src/engine/region",()=>({terrain:()=>mock.ground,elevation:()=>0,atBuilding:()=>mock.inside}));
vi.mock("../src/engine/river",()=>({waterDepth:()=>mock.water}));
vi.mock("../src/engine/effectSprites",()=>({effectDiagnostics:mock.diagnostics,prepareEffectSprites:()=>{},softParticleCap:()=>96,softParticles:mock.particles}));
import {updateParticles} from "../src/systems/particles";

function start(name:string,moisture:number,road:number,surface:string|undefined,water=0,mask=0){
 mock.ground.road=road;mock.ground.surface=surface;mock.water=water;
 mock.diagnostics.emitted=mock.diagnostics.skipped=0;mock.particles.length=0;
 world.seed=name;world.elapsed=5;world.floor=1;world.lift=0;world.groundWetness=moisture;
 world.particles=[];world.tracers=[];
 const car={x:0,z:0,angle:0,speed:5,wheelsLost:mask} as Car;
 world.player.car=car;world.player.x=0;world.player.z=0;
 updateParticles(0);return car;
}
function drive(car:Car){world.elapsed+=.1;world.player.z=car.z=1.7;updateParticles(0);}
test("actual particle update emits wet paved spray at trailing support points after distance, not time",()=>{
 const car=start("wet-pavement",.9,0,"asphalt");
 updateParticles(0);expect(mock.diagnostics.emitted).toBe(0);
 drive(car);
 expect(mock.diagnostics.emitted).toBe(4);
 expect(mock.particles.map(p=>p.kind)).toEqual(["splash","splash","splash","splash"]);
 expect(mock.particles.map(p=>p.x)).toEqual([-1,-1,1,1]);
 expect(mock.particles.every(p=>Math.abs(p.z-.4)<1e-8)).toBe(true);
 updateParticles(0);expect(mock.diagnostics.emitted).toBe(4);
});
test("missing rear wheel and old water/dirt paths retain correct particle counts",()=>{
 const broken=start("one-wheel",.9,0,"asphalt",0,1);drive(broken);
 expect(mock.particles.length).toBe(2);expect(mock.particles.every(p=>p.x===1&&p.kind==="splash")).toBe(true);
 const dry=start("dry-dirt",0,16,undefined);drive(dry);
 expect(mock.particles.length).toBe(2);expect(mock.particles.every(p=>p.kind==="dust")).toBe(true);
 const wetsoil=start("wet-soil",.9,16,undefined);drive(wetsoil);
 expect(mock.particles.length).toBe(0);
 const water=start("shallow-water",.9,0,undefined,.10);drive(water);
 expect(mock.particles.length).toBe(3);expect(mock.particles.every(p=>p.kind==="splash")).toBe(true);
});
