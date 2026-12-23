/** A grass card samples a small volume of curved blades, not one opaque
 * billboard face. Its normal leans along the tuft and never points underground.
 * Flat meadow mats stay almost horizontal; standing tips have more side light. */
export function cardNormal(rotation:number,tilt:number,standing:boolean,tip:number){
  const side=Math.sin(tilt)*(standing?(.69+.08*tip):.26);
  const y=standing?Math.max(.49,Math.cos(tilt)*.85+.22):Math.max(.75,Math.cos(tilt));
  const len=Math.hypot(side,y)||1;
  return {x:-Math.sin(rotation)*side/len,y:y/len,z:Math.cos(rotation)*side/len};
}
