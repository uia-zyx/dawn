export const weatherTypes = [
  {
    name: "ЯСНО",
    fog: 0.0038,
    light: 1,
    color: 0x92bfd4,
  },
  {
    name: "ДОЖДЬ",
    fog: 0.0105,
    light: 0.72,
    color: 0x778b99,
  },
  {
    name: "СНЕГ",
    fog: 0.0155,
    light: 0.88,
    color: 0xc4d2d8,
  },
  {
    name: "ТУМАН",
    fog: 0.0215,
    light: 0.8,
    color: 0x9ba9a6,
  },
  {
    name: "ГРОЗА",
    fog: 0.016,
    light: 0.56,
    color: 0x546276,
  },
];

/** Weather haze and local volumetric mist are separate. The orthographic
 * camera is above the player: an unadjusted EXP2 value paints the entire
 * visible swamp grey before the ground-layer attenuation is even applied. */
export function gameplayFogDensity(front:number,active:number) {
  const local=active===3&&front!==3;
  const density=weatherTypes[active]?.fog??weatherTypes[0].fog;
  return local?.0105:active===3?.0155:density*(active===0?1:.86);
}
