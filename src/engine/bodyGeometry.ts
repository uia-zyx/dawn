/** Shared hard-surface voxel volume: six broad, perfectly planar faces,
 * twelve tiny, flat chamfers and eight triangular corners. No curvature or
 * averaged corner normals. It retains a real box silhouette and avoids
 * infinitely sharp aliased highlights. The bevel is 7% of the unit width.
 */
export function bodyGeometry(bevel=.035) {
  const positions:number[]=[], normals:number[]=[], indices:number[]=[];
  const inner=.5-Math.max(.01,Math.min(.10,bevel));
  const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub=(a:number[],b:number[])=>a.map((x,i)=>x-b[i]);
  function face(points:number[][], direction:number[]){
    const length=Math.hypot(...direction), normal=direction.map(x=>x/length);
    const start=positions.length/3;
    // Babylon's default mesh orientation uses clockwise exterior faces.
    if(cross(sub(points[1],points[0]),sub(points[2],points[0])).reduce((d,v,k)=>d+v*normal[k],0)>0)
      points.reverse();
    for(const p of points){positions.push(...p);normals.push(...normal);}
    for(let i=1;i+1<points.length;i++)indices.push(start,start+i,start+i+1);
  }
  for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
    const u=(axis+1)%3,v=(axis+2)%3;
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{
      const p=[0,0,0];p[axis]=.5*side;p[u]=inner*x;p[v]=inner*y;return p;
    });
    const normal=[0,0,0];normal[axis]=side;face(points,normal);
  }
  for(let a=0;a<3;a++)for(let b=a+1;b<3;b++){
    const c=3-a-b;
    for(const sa of [-1,1])for(const sb of [-1,1]){
      const vertex=(outer:number,end:number)=>{
        const p=[0,0,0];
        p[a]=(outer===a?.5:inner)*sa;p[b]=(outer===b?.5:inner)*sb;p[c]=inner*end;
        return p;
      };
      const normal=[0,0,0];normal[a]=sa;normal[b]=sb;
      face([vertex(a,-1),vertex(b,-1),vertex(b,1),vertex(a,1)],normal);
    }
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
    const n=[x,y,z];
    face([0,1,2].map(axis=>n.map((s,i)=>s*(axis===i?.5:inner))),n);
  }
  return {positions,normals,indices};
}
