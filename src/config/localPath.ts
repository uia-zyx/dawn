import PF from "pathfinding";
import type { Point } from "../engine/types";
const finder=new PF.AStarFinder({diagonalMovement:PF.DiagonalMovement.OnlyWhenNoObstacles});
/** Local bounded A* plus reachable frontier for an inaccessible/distant target.
 * Each query builds a current collision snapshot. Diagonals cannot cut corners.
 */
export function localPath(from:Point,to:Point,pass:(p:Point)=>boolean,radius=12){
  const n=radius*2+1, x0=Math.floor(from.x)-radius,z0=Math.floor(from.z)-radius;
  const grid=new PF.Grid(n,n), point=(i:number,j:number)=>({x:x0+i+.5,z:z0+j+.5});
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    if(!(i===radius&&j===radius)&&!pass(point(i,j)))grid.setWalkableAt(i,j,false);
  // Only rank endpoints in our connected component. A target behind a
  // solid barrier otherwise makes a truncated list pick unreachable cells.
  const seen=new Uint8Array(n*n), queue=[radius*n+radius];
  seen[radius*n+radius]=1;
  let best=queue[0],distance=Infinity;
  for(let k=0;k<queue.length;k++){
    const code=queue[k],i=Math.floor(code/n),j=code%n,p=point(i,j);
    const d=(to.x-p.x)**2+(to.z-p.z)**2;
    if(d<distance){distance=d;best=code;}
    // For component discovery four-connected is sufficient: the selected
    // A* diagonal policy also requires both orthogonal neighbours.
    for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const ni=i+di,nj=j+dj,nc=ni*n+nj;
      if(grid.isWalkableAt(ni,nj)&&!seen[nc]){seen[nc]=1;queue.push(nc);}
    }
  }
  return finder.findPath(radius,radius,Math.floor(best/n),best%n,grid)
    .slice(1).map(([i,j])=>point(i,j));
}
