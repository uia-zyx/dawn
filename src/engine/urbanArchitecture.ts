import { sample } from "./scenery";

export type UrbanStyle="brick"|"panel"|"municipal"|"glass";
export type BuildingFace=(
  x:number,y:number,z:number,w:number,h:number,d:number,color:number,
)=>void;
export type UrbanSkin={
  style:UrbanStyle; wall:number; course:number; frame:number; roof:number; seam:number; cap:number;
  sky:number; glass:number; sill:number;
};
const skins:Record<UrbanStyle,UrbanSkin>={
  brick:{style:"brick",wall:0x9c6a51,course:0x724b43,frame:0xc2a188,roof:0x535751,seam:0x696b5e,cap:0xab8b71,sky:0x729298,glass:0x354c56,sill:0xd9bea0},
  panel:{style:"panel",wall:0xb4a999,course:0x8e8b82,frame:0x777e78,roof:0x666762,seam:0x797b73,cap:0xb7ae9b,sky:0x7d9ca3,glass:0x384f5c,sill:0xc9bdab},
  municipal:{style:"municipal",wall:0xb59d76,course:0x8d795c,frame:0x897863,roof:0x5c6358,seam:0x747c67,cap:0xbcae88,sky:0x779397,glass:0x3e555a,sill:0xd8c6a4},
  glass:{style:"glass",wall:0x7b8985,course:0x445957,frame:0x667772,roof:0x687775,seam:0x87908a,cap:0x93a39a,sky:0x7199a6,glass:0x3d5761,sill:0x9daea7},
};
export function urbanSkin(seed:number,x:number,z:number,kind:number,office=false):UrbanSkin {
  const f=sample(seed,x,z,8681);
  return skins[office||kind===16?(f>.43?"glass":"municipal"):kind===15||f<.45?"brick":"panel"];
}
function view(box:BuildingFace,r:number,side:number,south:boolean) {
  return (along:number,y:number,offset:number,w:number,h:number,d:number,color:number)=>{
    if(south)box(along,y,r+offset,w,h,d,color);
    else box(side*(r+offset),y,along,d,h,w,color);
  };
}
const evening=[0xffbf74,0xe99d65,0xffd49a,0xd39359];
const dusk=[0x675464,0x514b63,0x6a5960];
function glazing(s:UrbanSkin,roll:number,lit:boolean,warm:boolean,quiet:boolean){
  if(lit&&roll>(quiet?.74:.93))return {pane:evening[Math.floor(roll*41)%4],sky:0xcbb486,on:true};
  if(warm)return {pane:dusk[Math.floor(roll*41)%3],sky:0xb28a80,on:false};
  const tint=roll<.28 ? 0x466775 : roll>.65 ? 0x394857 : s.glass;
  return {pane:tint,sky:s.sky,on:false};
}

export function drawUrbanStorey(box:BuildingFace,seed:number,x:number,z:number,r:number,level:number,
 s:UrbanSkin,side:number,detail:boolean,lit:boolean,warm:boolean,quiet:boolean){
  const y=level*2.8,w=r*2+1;
  box(0,y+.045,0,w+.03,.20,w+.03,s.course);
  box(0,y+1.39,0,w,2.61,w,s.wall);
  for(const f of [true,false]){
    const face=view(box,r,side,f), office=s.style==="glass";
    const count=Math.max(2,Math.floor((w-.65)/(office?2.45:3.26))), gap=(w-.75)/count;
    face(0,y+.70,.525,w,.09,.089,s.sill);
    if(detail&&s.style==="brick"){
      face(0,y+.40,.517,w,.058,.056,s.course);
      face(0,y+2.42,.517,w,.063,.056,s.course);
    }
    for(let i=0;i<count;i++){
      const cursor=(i+.5-count/2)*gap;
      const hit=glazing(s,sample(seed,x+level*3+i,z+100*Number(f),8682),lit,warm,quiet);
      if(office){
        face(cursor,y+1.55,.515,gap*.92,1.58,.08,hit.pane);
        face(cursor,y+2.1,.565,gap*.91,.38,.034,hit.sky);
        if(detail)face(cursor-gap*.485,y+1.59,.583,.070,1.69,.06,s.frame);
      }else{
        const span=s.style==="municipal"?1.94:1.75;
        face(cursor,y+1.53,.535,span+.16,1.48,.10,s.frame);
        face(cursor,y+1.54,.60,span,1.24,.05,hit.pane);
        if(detail){
          face(cursor,y+1.95,.633,span-.04,.35,.024,hit.sky);
          face(cursor,y+1.54,.652,.063,1.29,.041,s.sill);
          if(!hit.on&&sample(seed,x+level,z+cursor,8683)>.62)
            face(cursor+span*.30,y+1.44,.631,span*.31,.93,.025,0x8d8281);
        }
        // Only a few structural stacks of balconies instead of arbitrary
        // repeated strips. Do not change collision or floor openings.
        if(f&&s.style!=="municipal"&&i===Math.floor(count*.64)&&
          (level%3!==0||s.style==="panel")){
          face(cursor,y+.28,1.05,span+.54,.21,1.17,s.sill);
          face(cursor,y+.74,1.61,span+.44,.66,.07,0x62766f);
          if(detail)for(const d of [-1,1])face(cursor+d*(span+.36)*.48,y+.73,1.05,.08,.56,1.05,s.frame);
        }
      }
      if(detail&&s.style==="panel"&&i>0)
        face(cursor-gap/2,y+1.43,.507,.035,2.51,.028,s.course);
      if(detail&&s.style==="municipal"&&i%2===0)
        face(cursor-gap*.52,y+1.39,.565,.16,2.54,.13,s.sill);
    }
    if(detail){
      for(const a of [-1,1])face(a*(r+.21),y+1.47,.535,.21,2.55,.14,s.cap);
    }
  }
}

export function drawUrbanRoof(box:BuildingFace,seed:number,x:number,z:number,r:number,
 h:number,s:UrbanSkin,detail:boolean) {
  const w=r*2+1.4;
  box(0,h,0,w,.35,w,s.roof);
  for(const side of [-1,1]){
    box(side*(r+.55),h+.32,0,.26,.56,w,s.cap);
    box(0,h+.32,side*(r+.55),w,.56,.26,s.cap);
    box(side*(r+.55),h+.64,0,.35,.11,w+.1,s.sill);
    box(0,h+.64,side*(r+.55),w+.1,.11,.35,s.sill);
  }
  if(!detail)return;
  // Felt seams remain legible at the overhead distance, with pixel-size
  // leak repair patches rather than a repeated full-roof checker pattern.
  const roll=sample(seed,x,z,8685), across=roll>.43;
  for(let i=-r+1.1;i<r-.7;i+=1.38){
    if(across)box(i,h+.19,0,.046,.023,w-.94,s.seam);
    else box(0,h+.19,i,w-.94,.023,.046,s.seam);
  }
  for(const a of [-1,1]){
    const dx=a*r*.56, dz=a*r*.29+(roll-.5)*2;
    box(dx,h+.185,dz,2.19,.035,.92,s.course);
    box(dx-a*.4,h+.204,dz+.13,1.15,.027,.91,s.roof);
  }
  const annex=roll<.5?-r*.43:r*.40;
  const concrete=s.style!=="glass";
  if(concrete){
    box(annex,h+.97,-r*.30,3.54,1.6,2.52,s.wall);
    box(annex,h+1.82,-r*.30,3.8,.18,2.8,s.cap);
    box(annex+.18,h+.93,-r*.30+1.27,1.02,1.37,.058,s.glass);
    box(annex+.13,h+.43,-r*.30+1.54,1.35,.17,.48,s.sill);
  }else{
    box(annex,h+.56,-r*.30,3.28,.79,2.73,s.frame);
    box(annex,h+.99,-r*.30,3.51,.16,2.92,s.cap);
    for(let i=-1;i<=1;i++)box(annex+i*.74,h+1.08,-r*.30,.49,.055,2.27,s.glass);
  }
  for(const dx of [r*.27,r*.58]){
    const dz=r*.48;
    box(dx,h+.56,dz,1.02,.76,1.12,s.frame);
    box(dx,h+.98,dz,1.11,.12,1.17,s.cap);
    for(let k=-1;k<=1;k++)box(dx+k*.25,h+1.05,dz,.085,.044,.83,s.glass);
  }
  const dz=-r*.57,dx=-annex;
  if(s.style==="brick"||s.style==="municipal"){
    box(dx,h+.94,dz,.78,1.55,.80,s.course);
    box(dx,h+1.77,dz,.92,.13,.95,s.cap);
    box(dx,h+1.85,dz,.63,.039,.65,s.glass);
  } else {
    box(dx,h+1.33,dz,.11,2.38,.11,s.frame);
    for(let j=0;j<3;j++)
      box(dx,h+1.99+j*.23,dz,1.51-j*.28,.058,.063,s.sill);
  }
}

export function drawUrbanGroundFace(box:BuildingFace,s:UrbanSkin,w:number,d:number,kind:"window"|"door"|"wall",
 open:boolean,broken:boolean,roll:number){
  const trans=w<d,width=Math.max(w,d),depth=Math.min(w,d);
  const at=(u:number,y:number,v:number,ww:number,hh:number,dd:number,c:number)=>{
    if(trans)box(v,y,u,dd,hh,ww,c);else box(u,y,v,ww,hh,dd,c);
  };
  if(kind==="door"){
    if(open){at(0,.11,0,width,.06,depth+.2,s.sill);return;}
    at(0,.95,0,width,1.90,depth,s.frame);
    at(0,1.13,0,width-.43,1.53,depth+.052,s.glass);
    at(0,1.54,0,width-.51,.57,depth+.069,s.sky);
    at(0,1.18,0,.074,1.61,depth+.11,s.cap);
    at(0,1.04,0,width-.43,.085,depth+.12,s.sill);
    at(0,1.96,0,width+.085,.18,depth+.24,s.cap);
    return;
  }
  if(kind==="window"){
    at(0,.445,0,width,.89,depth,s.wall);
    at(0,2.38,0,width,.44,depth,s.wall);
    at(0,1.51,0,width-.17,1.33,depth+.039,s.frame);
    at(0,1.49,0,width-.32,1.14,depth+.082,roll<.29?0x4c6972:s.glass);
    at(0,1.84,0,width-.37,.35,depth+.10,s.sky);
    at(-.28,1.46,0,.068,1.17,depth+.13,s.sill);
    at(0,.89,0,width+.05,.105,depth+.28,s.sill);
    return;
  }
  at(0,1.28,0,width,2.56,depth,broken?0x78695e:s.wall);
  at(0,.21,0,width,.32,depth+.096,s.course);
  at(0,2.44,0,width,.12,depth+.12,s.cap);
  if(s.style==="brick"){
    at(-.44,1.08,0,width*.37,.052,depth+.042,s.course);
    at(.41,.70,0,width*.37,.052,depth+.042,s.course);
    at(0,1.66,0,width,.08,depth+.052,s.sill);
  } else if(s.style==="panel"){
    at(width*.46,1.37,0,.046,2.08,depth+.035,s.course);
  } else if(s.style==="municipal") {
    at(0,1.39,0,.30,2.03,depth+.16,s.sill);
  }
  if(broken)at(0,1.34,0,width,.15,depth+.18,0x563e33);
}
