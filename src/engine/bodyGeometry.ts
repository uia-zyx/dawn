/** Shared rounded unit-volume for character silhouettes, not scenery or props.
 * Six tessellated patches of a cube projected onto a rounded cube. Duplicate
 * seam vertices use the same analytic normals, so edges read softly in sunlight.
 */
export function bodyGeometry() {
  const positions:number[]=[], normals:number[]=[], indices:number[]=[];
  const samples=[-.5,-.16,.16,.5];
  for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
    const u=(axis+1)%3,v=(axis+2)%3,start=positions.length/3;
    for(const y of samples)for(const x of samples){
      const p=[0,0,0];p[axis]=.5*side;p[u]=x;p[v]=y;
      const core=p.map(n=>Math.max(-.16,Math.min(.16,n)));
      const direction=p.map((n,i)=>n-core[i]);
      const length=Math.hypot(...direction);
      for(let d=0;d<3;d++){
        const n=direction[d]/length;
        normals.push(n);
        positions.push(core[d]+.34*n);
      }
    }
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const i=start+row*4+col,j=i+1,k=i+4,l=k+1;
      // Babylon's default mesh orientation uses clockwise exterior faces.
      if(side>0)indices.push(i,k,j,j,k,l);
      else indices.push(i,j,k,j,l,k);
    }
  }
  return {positions,normals,indices};
}
