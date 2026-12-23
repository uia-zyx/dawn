/** Shared camera-independent spotlight pose. Position is a little ahead of
 * the chest, pointed down the terrain rather than a painted cone. At night the
 * ray strikes the ground a few metres ahead and fades into the surroundings. */
export const flashlightOptics={
  angle:1.38,innerAngle:.72,range:23,radius:.16,
  height:1.33,reach:5,pitch:-.31,
} as const;
export function flashlightPose(x:number,z:number,angle:number,floorHeight:number,
  ground:(x:number,z:number)=>number){
  const s=Math.sin(angle),c=Math.cos(angle),look=flashlightOptics.reach;
  const px=x+s*.28,pz=z+c*.28;
  const base=ground(x,z);
  const rise=ground(x+s*look,z+c*look)-base;
  // Indoors, the floor height is separate from the terrain, so don't point a
  // second-storey torch at the first floor. Exterior slopes stay followed.
  const pitch=Math.max(-.62,Math.min(.24,flashlightOptics.pitch+rise/look));
  const n=Math.hypot(s,pitch,c)||1;
  return {x:px,y:base+floorHeight+flashlightOptics.height,z:pz,
    dx:s/n,dy:pitch/n,dz:c/n};
}
