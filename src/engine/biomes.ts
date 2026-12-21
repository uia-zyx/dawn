export type Habitat = "open" | "forest" | "marsh" | "shore" | "rock" | "snow";
export type Ground = { edge:number; road:number; h:number; wet:boolean; forest:number; patch:number; cold?:number };
export function habitat(t:Ground):Habitat {
  if((t.cold??0)>.54&&t.h>1.3&&t.road>4.9&&t.edge>3)return "snow";
  if(t.h>=9.6&&t.edge>12&&t.road>8) return "snow";
  if(t.h>=5.6&&t.edge>8&&t.road>5) return "rock";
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
