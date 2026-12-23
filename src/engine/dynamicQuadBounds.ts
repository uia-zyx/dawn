import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";

/** A fixed-capacity vertex/index buffer can draw just its live quads. Once
 * indexCount is smaller than the full buffer, Babylon's former global
 * submesh becomes non-global and requires its own BoundingInfo. In
 * particular transparent rendering sorts immediately by its bounding sphere.
 * Retain one bound shared by the mesh and submesh for both full and partial
 * ranges; reconstruct its actual visible extents without allocating arrays
 * or changing GPU buffer capacities each frame. */
export class DynamicQuadBounds {
  private readonly min=Vector3.Zero();
  private readonly max=Vector3.Zero();
  private readonly bounds=new BoundingInfo(this.min,this.max);
  constructor(private readonly mesh:Mesh){
    mesh.setBoundingInfo(this.bounds);
    mesh.subMeshes[0].setBoundingInfo(this.bounds);
  }
  update(positions:Float32Array,count:number){
    const mesh=this.mesh,sub=mesh.subMeshes[0];
    if(!Number.isInteger(count)||count<0||count*12>positions.length||count*6>mesh.getTotalIndices())
      throw new RangeError("Invalid live quad count");
    if(count){
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for(let i=0,end=count*12;i<end;i+=3){
        const x=positions[i],y=positions[i+1],z=positions[i+2];
        x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
        x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);
      }
      this.min.set(x0,y0,z0);this.max.set(x1,y1,z1);
      this.bounds.reConstruct(this.min,this.max,mesh.computeWorldMatrix(true));
    }
    // Reattach the same object if the engine rebuilt geometry after a
    // context restore. Disabled zero-count meshes retain a valid bound.
    mesh.setBoundingInfo(this.bounds);sub.setBoundingInfo(this.bounds);
    sub.indexCount=count*6;
    mesh.setEnabled(count>0);
  }
}
