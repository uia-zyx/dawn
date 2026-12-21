import type { Point } from "./types";
export type Footprint = Point & { radius: number };

// Buckets preserve insertion order and store the whole building footprint,
// so this returns the same first matching building as a linear scan.
export function makeSiteIndex<T extends Footprint>(size: number) {
  const grid = new Map<string, T[]>();
  const coord = (n: number) => Math.floor(n / size);
  const key = (x: number, z: number) => x + "," + z;
  let maxRadius = 0, order=0;
  let rank=new WeakMap<T,number>();
  function neighborhood(p:Point,margin:number) {
    const x0=coord(p.x-margin), x1=coord(p.x+margin), z0=coord(p.z-margin), z1=coord(p.z+margin);
    if(x0===x1&&z0===z1)return grid.get(key(x0,z0))??[];
    const found=new Set<T>();
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)
      for(const s of grid.get(key(x,z))??[])found.add(s);
    return [...found];
  }
  return {
    clear() { grid.clear(); maxRadius=order=0; rank=new WeakMap(); },
    add(s: T) {
      rank.set(s,order++);
      maxRadius = Math.max(maxRadius, s.radius);
      for (let x = coord(s.x - s.radius); x <= coord(s.x + s.radius); x++)
        for (let z = coord(s.z - s.radius); z <= coord(s.z + s.radius); z++) {
          const k = key(x, z), list = grid.get(k);
          if (list) list.push(s);
          else grid.set(k, [s]);
        }
    },
    remove(s: T) {
      rank.delete(s);
      for (let x = coord(s.x - s.radius); x <= coord(s.x + s.radius); x++)
        for (let z = coord(s.z - s.radius); z <= coord(s.z + s.radius); z++) {
          const k = key(x, z), list = grid.get(k);
          if (!list) continue;
          const idx = list.indexOf(s);
          if (idx >= 0) list.splice(idx, 1);
          if (!list.length) grid.delete(k);
        }
    },
    candidates(p: Point, margin=0) { return neighborhood(p,Math.max(0,margin)); },
    find(p: Point, margin = 0) {
      const match=(s:T)=>Math.max(Math.abs(p.x-s.x),Math.abs(p.z-s.z))<=s.radius+margin;
      if(margin<=0||coord(p.x-margin)===coord(p.x+margin)&&coord(p.z-margin)===coord(p.z+margin))
        return grid.get(key(coord(p.x),coord(p.z)))?.find(match);
      // A setback can span buckets; preserve the first hit in generation
      // order even when neighboring buckets contain overlapping sites.
      let first:T|undefined, min=Infinity;
      for(const s of neighborhood(p,margin)){
        const n=rank.get(s)??Infinity;
        if(n<min&&match(s)){first=s;min=n;}
      }
      return first;
    },
    get cells() { return grid.size; },
    get maxRadius() { return maxRadius; },
  };
}
