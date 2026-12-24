import { expect,test,vi } from "vitest";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { Viewport } from "@babylonjs/core/Maths/math.viewport";
import { campWard } from "../src/config/filmBlocking";
vi.mock("../src/engine/render",async()=>{
 const { NullEngine }=await import("@babylonjs/core/Engines/nullEngine");
 const { Scene }=await import("@babylonjs/core/scene");
 const { Mesh }=await import("@babylonjs/core/Meshes/mesh");
 const { DirectionalLight }=await import("@babylonjs/core/Lights/directionalLight");
 const { HemisphericLight }=await import("@babylonjs/core/Lights/hemisphericLight");
 const scene=new Scene(new NullEngine());
 const batch=(name:string,offset:number)=>({mesh:new Mesh(name,scene),offset});
 return {scene,lowPower:true,dynamic:batch("film",0),bodyVolumes:batch("body",7),skinVolumes:batch("subsurface-skin-volumes",11),sun:new DirectionalLight("sun",Vector3.Down(),scene),ambient:new HemisphericLight("ambient",Vector3.Up(),scene)};
});
import {enterFilmLight,filmAltitude} from "../src/engine/filmLight";
import {bodyVolumes,skinVolumes} from "../src/engine/render";
test("stage skin and body raw instance heights agree; both offsets restore on exit",()=>{
 const root=skinVolumes.mesh.position.y;
 for(const shadows of [false,true]){
  const restore=enterFilmLight(shadows);
  expect(bodyVolumes.offset).toBe(filmAltitude);
  expect(skinVolumes.offset).toBe(filmAltitude);
  expect(skinVolumes.mesh.position.y).toBe(root);
  for(const height of [.25,1.05,1.54,2.1]){
   const old=Matrix.Translation(2.28,Math.fround(height),.94).multiply(Matrix.Translation(0,filmAltitude,0));
   const fixed=Matrix.Translation(2.28,height+skinVolumes.offset,.94);
   expect(Math.abs(old.m[13]-fixed.m[13])).toBeLessThan(.0001);
   expect(fixed.m[13]).toBeGreaterThan(600);
  }
  // Actual opening ward camera and the representative exposed Nina neck/head.
  const [x,y,z,tx,ty,tz]=campWard(0,false).camera;
  const view=Matrix.LookAtLH(new Vector3(x,y+filmAltitude,z),new Vector3(tx,ty+filmAltitude,tz),Vector3.Up());
  const transform=view.multiply(Matrix.PerspectiveFovLH(.67,1.5,.1,1000));
  const project=(height:number)=>Vector3.Project(new Vector3(2.28,height,.94),Matrix.Identity(),transform,new Viewport(0,0,1200,800));
  const rawBefore=project(1.54),rawFixed=project(1.54+skinVolumes.offset);
  expect(rawBefore.y).toBeGreaterThan(2000);
  expect(rawFixed.x).toBeGreaterThan(0);
  expect(rawFixed.x).toBeLessThan(1200);
  expect(rawFixed.y).toBeGreaterThan(0);
  expect(rawFixed.y).toBeLessThan(800);
  restore();
  expect(bodyVolumes.offset).toBe(7);
  expect(skinVolumes.offset).toBe(11);
  expect(skinVolumes.mesh.position.y).toBe(root);
 }
});
