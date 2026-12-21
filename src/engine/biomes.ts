export type Habitat = "open" | "forest" | "marsh" | "shore" | "rock" | "snow";
export type Ground = { edge:number; road:number; h:number; wet:boolean; forest:number; patch:number; cold?:number; snowline?:number };
// A massif supplies its own snowline. The default supports standalone ground samples.
export function isMountain(height: number, cold = 0, snowline?:number) {
  return height >= (snowline ?? (9.6 - 1.6 * Math.max(0, Math.min(1, cold))));
}

export function localPrecipitation(
  front: number, mountain: boolean, air: number, localFog: boolean,
) {
  if (front === 2) return mountain ? 2 : 1;
  if (mountain && air <= 0 && (front === 1 || front === 4)) return 2;
  return localFog && front === 0 ? 3 : front;
}

export function habitat(t:Ground):Habitat {
  if(isMountain(t.h,t.cold,t.snowline)&&t.edge>3&&t.road>4.9) return "snow";
  if(t.h>=(t.snowline===undefined?5.6:t.snowline*.43)&&t.edge>8&&t.road>5) return "rock";
  if(t.wet&&t.edge>=-.3&&t.edge<13&&t.road>4) return "marsh";
  if(t.edge<2&&t.road>4) return "shore";
  return t.forest>.12?"forest":"open";
}
export const habitatLabel:Record<Habitat,string>={
  open:"ПОЛЕ",forest:"ЛЕС",marsh:"БОЛОТО",shore:"БЕРЕГ",rock:"СКАЛЫ",snow:"СНЕЖНЫЕ СКАЛЫ",
};
export function grassHeight(kind:Habitat,roll:number){
  return kind==="marsh" ? .75+roll*1.12 : kind==="shore" ? .43+roll*.62
    : kind==="snow"||kind==="rock" ? 0 : .21+roll*(kind==="forest"?.47:.36);
}
export function ridgeTone(kind:Habitat,up:number,variant:number,patch:number){
  const exposed=up<.83&&variant<.83;
  if(kind==="snow") return exposed ? (patch>.16?0x687a86:0x566774) :
    (patch<-.31?0xb7cbd4:patch>.31?0xf0edde:0xd9e4e6);
  return patch>.16?0x756f69:patch<-.22?0x536069:0x666970;
}
