import { expect,test } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicQuadBounds } from "../src/engine/dynamicQuadBounds";
function make(cap:number){
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh("quads",scene),positions=new Float32Array(cap*12),indices:number[]=[];
 for(let i=0;i<cap;i++){
   const v=i*4,x=100+i*2;
   positions.set([x,3,200,x+1,3,200,x+1,4,201,x,4,201],i*12);
   indices.push(v,v+1,v+2,v,v+2,v+3);
 }
 mesh.setVerticesData(VertexBuffer.PositionKind,positions,true);mesh.setIndices(indices);
 mesh.alwaysSelectAsActiveMesh=true;
 return {engine,scene,mesh,positions};
}
test('Babylon 8 global submesh loses its sphere when indexCount is reduced without explicit bounds',()=>{
 const {engine,mesh}=make(192);
 const sub=mesh.subMeshes[0];expect(sub.IsGlobal).toBe(true);expect(sub.getBoundingInfo()).toBeDefined();
 sub.indexCount=6;expect(sub.IsGlobal).toBe(false);expect(sub.getBoundingInfo()).toBeUndefined();
 // The exact unchecked dereference in RenderingGroup._RenderSorted.
 expect(()=>sub.getBoundingInfo().boundingSphere.centerWorld).toThrow(TypeError);
 engine.dispose();
});
test('all partial, full and hidden live ranges retain the same sphere and active vertex extents',()=>{
 for(const cap of [48,96,192]){
  const {engine,scene,mesh,positions}=make(cap);mesh.position.set(13,2,-7);
  const camera=new FreeCamera("camera",new Vector3(100,50,100),scene);camera.setTarget(new Vector3(111,4,200));scene.activeCamera=camera;
  const mat=new StandardMaterial("transparent",scene);mat.alpha=.5;mesh.material=mat;
  const update=new DynamicQuadBounds(mesh);const bounds=mesh.getBoundingInfo(),sub=mesh.subMeshes[0];
  update.update(positions,0);expect(mesh.isEnabled()).toBe(false);expect(sub.indexCount).toBe(0);expect(sub.getBoundingInfo()).toBe(bounds);
  for(let n=1;n<=cap;n++){
    update.update(positions,n);
    expect(sub.indexCount).toBe(n*6);expect(mesh.isEnabled()).toBe(true);
    expect(sub.getBoundingInfo()).toBe(bounds);expect(mesh.getBoundingInfo()).toBe(bounds);
    expect(bounds.minimum.x).toBe(100);expect(bounds.maximum.x).toBe(100+(n-1)*2+1);
    expect(bounds.boundingSphere.centerWorld.x).toBeCloseTo((bounds.minimum.x+bounds.maximum.x)/2+13);
    expect(bounds.boundingSphere.centerWorld.y).toBeCloseTo(5.5);expect(bounds.boundingSphere.centerWorld.z).toBeCloseTo(193.5);
    expect(sub.IsGlobal).toBe(n===cap);
  }
  // Shrink from full to partial, hide and reappear; stale tail vertices
  // no longer pull the depth-sorting centre away from live particles.
  for(const n of [cap-1,1,0,2,cap,0,1]){
    update.update(positions,n);
    expect(sub.getBoundingInfo()).toBe(bounds);
    expect(sub.indexCount).toBe(n*6);
    expect(mesh.isEnabled()).toBe(n>0);
    if(n){expect(bounds.maximum.x).toBe(100+(n-1)*2+1);expect(()=>scene.render()).not.toThrow();}
  }
  engine.dispose();
 }
});
