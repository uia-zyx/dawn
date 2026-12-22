import { sample } from "./scenery";

// A tile of the shared RGBA atlas.
export const plantTile = { broadleaf:0, needle:1, grass:2, wheat:3, meadow:4, marsh:5, flower:8 } as const;
export type PlantTile=typeof plantTile[keyof typeof plantTile];
export type Card = Readonly<{
  x:number; y:number; z:number; width:number; height:number;
  rotation:number; tilt:number; tint:number; tile:PlantTile;
}>;
export const plantBudget = {
  crownCards:12, crownCardsLow:6,
  grassCards:1550, grassCardsLow:850,
} as const;

export function crownDesign(seed:number, x:number, z:number, base:number, pine:boolean, wet:boolean, low:boolean) {
  const rand=(n:number)=>sample(seed,x,z,n);
  const height=pine?4.7+rand(0)*2.65:wet?3.2+rand(0)*1.5:3.8+rand(0)*2.3;
  const radius=pine?.92+rand(1)*.48:1.04+rand(1)*.74;
  const angle=rand(2)*Math.PI*2;
  const tone=pine?[0x335d52,0x477951,0x659759,0x8eac62]
    : wet?[0x4b6840,0x72954b,0x99ac54,0xb9c36b]
    : rand(3)>.86?[0x984538,0xb65f42,0xd78b50,0xecb060]
    : rand(3)>.56?[0x746347,0x98814b,0xc3a453,0xe1bb64]
    : [0x45653d,0x6a8a43,0x93aa4d,0xb6ba57];
  const cards:Card[]=[];
  const tiers=pine?(low?4:6):(low?2:3);
  const add=(dx:number,y:number,dz:number,width:number,rotation:number,tilt:number,tint:number) =>
    cards.push({x:x+dx,y:base+y,z:z+dz,width,height:width*.92,rotation,tilt,tint,
      tile:pine?plantTile.needle:plantTile.broadleaf});
  for(let i=0;i<tiers;i++) {
    const t=i/tiers;
    const spread=radius*(pine?1.13-t*.68:.85+Math.sin(t*Math.PI)*.44);
    const y=height*(pine?.47+t*.48:.55+t*.33);
    if(pine) {
      add(0,y,0,spread*2.7,angle+i*.82,.15,tone[Math.min(3,Math.floor(t*4))]);
      if(!low&&i<tiers-1)
        add(Math.cos(angle+i)*spread*.17,y+.30,Math.sin(angle+i)*spread*.16,spread*2.35,
          angle+i*.82+1.85,-.56,tone[Math.min(3,Math.floor(t*4)+1)]);
    } else {
      add(0,y,0,spread*2.76,angle+i*1.41,.2,tone[i]);
      const lobes=low?1:2;
      for(let j=0;j<lobes;j++) {
        const a=angle+i*2.2+j*2.55;
        add(Math.sin(a)*spread*.58,y+.25,Math.cos(a)*spread*.58,spread*(1.54+rand(31+i*3+j)*.38),
          a+.7,j?-.43:.49,tone[Math.min(3,i+j+1)]);
      }
    }
  }
  add(0,height*.99,0,radius*(pine?.85:1.22),angle+.32,pine?.43:.22,tone[3]);
  const bark=pine?0x5b4437:wet?0x776747:0xbbad97;
  return { cards, bark, height, radius, angle, pine };
}

export type RankedPlant = { card: Card; rank: number };

export function budgetGrass(mats:RankedPlant[], accents:RankedPlant[], low:boolean){
  const limit=low?plantBudget.grassCardsLow:plantBudget.grassCards;
  const matGoal=Math.round(limit*(low?.72:.67));
  const takeMats=Math.min(mats.length,Math.max(matGoal,limit-accents.length));
  const takeAccents=Math.min(accents.length,limit-takeMats);
  // Sorting by seed instead of row order avoids running out of the budget on
  // one edge of the chunk. The extra rows are never uploaded to the GPU.
  const take=(list:RankedPlant[],n:number)=>list.length>n
    ? list.sort((a,b)=>a.rank-b.rank).slice(0,n).map(x=>x.card)
    : list.map(x=>x.card);
  return [...take(mats,takeMats),...take(accents,takeAccents)];
}
