import { sample } from "./scenery";
import type { Stem, Vec } from "./forestArt";

// A tile of the shared RGBA atlas.
export const plantTile = { broadleaf:0, needle:1, grass:2, wheat:3, meadow:4, marsh:5, flower:8, fern:11, litter:12, looseLeaf:15 } as const;
export type PlantTile=typeof plantTile[keyof typeof plantTile];
export type Card = Readonly<{
  x:number; y:number; z:number; width:number; height:number;
  rotation:number; tilt:number; tint:number; tile:PlantTile;
  variant?:9|10; lift?:number;
  /** Height above the terrain mesh for flat natural ground-cover cards. */
  drape?:number;
}>;
export const plantBudget = {
  crownCards:14, crownCardsLow:8,
  grassCards:1550, grassCardsLow:850,
} as const;

export function crownSize(seed:number,x:number,z:number,pine:boolean,wet:boolean){
  const h=sample(seed,x,z,0),r=sample(seed,x,z,1);
  return {height:pine?5.0+h*3.4:wet?3.7+h*2.1:4.2+h*3,
    radius:pine?1.18+r*.81:1.55+r*.92};
}
export function crownDesign(seed:number, x:number, z:number, base:number, pine:boolean, wet:boolean, low:boolean) {
  const rand=(n:number)=>sample(seed,x,z,n);
  const species=pine?(rand(8)>.68?"redpine":"spruce"):wet?"alder":rand(8)>.63?"birch":"oak";
  const {height,radius}=crownSize(seed,x,z,pine,wet);
  const angle=rand(2)*Math.PI*2;
  const tone=pine?[0x315644,0x45734a,0x639457,0x849f62]
    : wet?[0x475e35,0x699148,0x8fa852,0xaab66b]
    : rand(3)>.91?[0x8c4c35,0xb76945,0xcc874c,0xe5a86b]
    : rand(3)>.76?[0x716341,0x92814e,0xb79c57,0xd5b773]
    : [0x40603b,0x608644,0x88a34c,0xa8b561];
  const bark=pine?(species==="redpine"?0x805a44:0x685141):
    species==="birch"?0xb0a796:wet?0x786248:0x79604f;
  const cards:Card[]=[], stems:Stem[]=[];
  const push=(dx:number,y:number,dz:number,width:number,tall:number,rotation:number,tilt:number,tint:number,variant=false)=>
    cards.push({x:x+dx,y:base+y,z:z+dz,width,height:tall,rotation,tilt,tint,
      lift:width*(pine?.135:.19),variant:variant?(pine?10:9):undefined,
      tile:pine?plantTile.needle:plantTile.broadleaf});
  const leaningX=Math.cos(angle)*radius*(.21+rand(12)*.27),
    leaningZ=Math.sin(angle)*radius*(.21+rand(12)*.27);
  const center=(t:number):Vec=>[x+leaningX*t**1.6,base+height*t,z+leaningZ*t**1.6];
  const thickness=(pine?.18:.24)+rand(10)*.10, treeTile=species==="birch"?14:13;
  const addStem=(a:Vec,b:Vec,start:number,end:number,tint=bark)=>stems.push({a,b,start,end,tint,tile:treeTile});
  let previous=0;
  for(const t of low?[.48,.96]:[.22,.55,.96]){
    addStem(center(previous),center(t),thickness*(1-previous*.91),thickness*(1-t*.91));
    previous=t;
  }
  if(!low){
    for(let i=0;i<3;i++){
      const a=angle+i*2.39996,reach=.38+rand(60+i)*.37;
      addStem(center(.055),[x+Math.cos(a)*reach,base-.035,z+Math.sin(a)*reach],
        thickness*.66,.034,0x686343);
      const n=pine?.44+i*.12:.44+i*.09, branch=center(n);
      const tip=radius*(pine?.84:.68+rand(64+i)*.36);
      addStem(branch,[branch[0]+Math.cos(a)*tip,branch[1]+height*(pine?.09:.18),branch[2]+Math.sin(a)*tip],
        thickness*(.36-i*.046),.022);
    }
  }
  if(pine){
    const layers=low?4:6;
    const start=species==="redpine"?.55:.41;
    for(let i=0;i<layers;i++){
      const t=i/layers,n=start+t*(.96-start),point=center(n);
      const spread=radius*(1.29-t*.91)*(1+(rand(20+i)-.5)*.24);
      const yaw=angle+i*1.07;
      push(point[0]-x,n*height,point[2]-z,spread*2.58,spread*2.3,yaw,
        .21+(rand(85+i)-.5)*.38,tone[Math.min(3,Math.floor(t*4))],species==="redpine"||i%3===2);
      if(!low&&i<layers-1){
        const off=spread*.37;
        push(point[0]-x+Math.cos(yaw)*off,n*height+.35,point[2]-z+Math.sin(yaw)*off,
          spread*2.1,spread*1.78,yaw+.89,i%2===0?.73:-.65,tone[Math.min(3,Math.floor(t*4)+1)],i%2===1);
      }
    }
  }else{
    const tiers=low?2:3,lobes=low?3:4;
    for(let i=0;i<tiers;i++){
      const n=.53+i*.135,point=center(n),spread=radius*(.83+Math.sin(i*.9)*.35);
      for(let j=0;j<lobes;j++){
        const a=angle+i*1.41+j*2*Math.PI/lobes+(rand(31+i*4+j)-.5)*.39;
        const s=spread*(.43+.23*rand(49+i*4+j));
        const w=spread*(1.55+.58*rand(71+i*4+j));
        push(point[0]-x+Math.cos(a)*s,n*height+.32*rand(92+i*4+j),
          point[2]-z+Math.sin(a)*s,w,w*(.77+.20*rand(101+i*4+j)),
          a+1.12,(j%2===0?.38:-.46)+(rand(120+i*4+j)-.5)*.37,
          tone[Math.min(3,i+Number(j%3===0))],species==="birch"||j%3===1);
      }
    }
  }
  const cap=center(.97);
  push(cap[0]-x,height*.97,cap[2]-z,radius*(pine?1.0:1.44),radius*(pine?1.01:1.21),
    angle+.32,pine?.42:.28,tone[3],species==="birch"||species==="redpine");
  return { cards, stems, bark, height, radius, angle, pine, species };
}

export type RankedPlant = { card: Card; rank: number };

export function budgetGrass(mats:RankedPlant[], accents:RankedPlant[], low:boolean, understory:RankedPlant[]=[]){
  const habitatSlots=Math.min(understory.length,low?38:80);
  const limit=(low?plantBudget.grassCardsLow:plantBudget.grassCards)-habitatSlots;
  const matGoal=Math.round(limit*(low?.72:.67));
  const takeMats=Math.min(mats.length,Math.max(matGoal,limit-accents.length));
  const takeAccents=Math.min(accents.length,limit-takeMats);
  // Sorting by seed instead of row order avoids running out of the budget on
  // one edge of the chunk. The extra rows are never uploaded to the GPU.
  const take=(list:RankedPlant[],n:number)=>list.length>n
    ? list.sort((a,b)=>a.rank-b.rank).slice(0,n).map(x=>x.card)
    : list.map(x=>x.card);
  return [...take(mats,takeMats),...take(accents,takeAccents),...take(understory,habitatSlots)];
}
