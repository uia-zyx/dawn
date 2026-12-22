import {wildlife,type Wildlife} from "../systems/animals";
import {world} from "./state";
import {atBuilding,elevation} from "./region";
import {bodyVolumes,dynamic,lowPower} from "./render";
import type {Point} from "./types";
import {dist} from "./math";

const dogCoats=[0x855338,0x423e38,0xc0ad8e,0x694e40,0xb87b4b,0x8e8a7b];
const dogMark=[0xc0a37c,0x8d7565,0xe0d4c3,0x422f28,0xdbc0a3,0x4c4947];
const birdCoats=[0x46525c,0x353639,0x937e61,0x6e7478,0x533f37,0x555f6a];
type Posed=Point&{angle:number;step:number};

function painter(p:Posed,height=0){
  const c=Math.cos(p.angle),s=Math.sin(p.angle), base=elevation(p.x,p.z)+height;
  return (x:number,y:number,z:number,w:number,h:number,d:number,color:number,round=false,turn=0)=>{
    (round?bodyVolumes:dynamic).box(p.x+x*c+z*s,base+y,p.z-x*s+z*c,w,h,d,color,p.angle+turn,0,0,"fabric","human");
  };
}
function dog(p:Posed,v:number,sick:boolean,pet=false,dead=false){
  const b=painter(p);
  const c=sick?0x67684f:dogCoats[v],mark=sick?0x3e4940:dogMark[v];
  const stride=dead?0:Math.sin(p.step)*.12, bob=dead?-.34:.032*Math.sin(p.step*2), head=sick?-.07:.012;
  b(0,.50+bob,-.13,.43,.41,.83,c,true);
  b(0,.685+bob,-.17,.40,.09,.62,mark);
  b(0,.335+bob,-.06,.36,.10,.53,mark);
  b(0,.63+bob,.235,.43,.46,.39,mark,true);
  b(0,.76+bob+head,.42,.35,.33,.34,c,true);
  b(0,.805+bob+head,.572,.27,.12,.064,mark);
  b(0,.66+bob+head,.63,.24,.135,.29,mark,true);
  b(0,.68+bob+head,.765,.137,.087,.07,0x312c29,true);
  for(const sign of [-1,1]){
    b(sign*.119,.94+bob+head,.37,.11,sick?.12:.17,.13,mark);
    b(sign*.119,1.023+bob+head,.365,.071,sick?.06:.12,.085,c);
    b(sign*.124,.806+bob+head,.562,.054,.047,.045,sick?0xc47759:0x22221e);
    if(!dead){
      b(sign*.16,.23,.22+sign*stride,.121,.40,.15,c,true);
      b(sign*.17,.25,-.46-sign*stride,.15,.41,.18,mark,true);
      if(!lowPower){
        b(sign*.16,.064,.26+sign*stride,.142,.115,.20,mark,true);
        b(sign*.17,.064,-.40-sign*stride,.152,.113,.20,mark,true);
      }
    }
  }
  if(!dead){
    const wag=Math.sin(p.step*1.25+p.angle)*(pet?.15:.073);
    b(wag*.45,.68,-.60,.101,.12,.343,mark,true,wag*1.6);
    b(wag,.74,-.79,.084,.085,.20,c,true,wag*1.8);
  }
  if(pet){
    b(0,.651+bob,.326,.44,.091,.35,0x3a818e);
    b(0,.575+bob,.497,.104,.105,.035,0xe9b651);
  }else if(sick)
    b(.18,.53+bob,-.24,.058,.17,.23,0x7d5248);
}
function bird(a:Wildlife){
  const dead=a.hp<=0,b=painter(a,a.height);
  const core=a.infected?0x313e37:birdCoats[a.variant];
  const pale=a.infected?0x879077:0xbdb6a4;
  const flap=dead||a.height<.3?0:Math.sin(a.step);
  if(dead){
    const tumble=a.height>.04?Math.sin(a.step)*.12:0;
    b(0,.09+tumble,0,.24,.14,.29,core,true,.45);
    b(.10,.066,-.13,.14,.085,.12,core,true,.75);
    b(-.16,.038,-.015,.29,.038,.16,pale,false,-.6);
    b(.17,.04,.055,.26,.034,.15,core,false,.9);
    b(.08,.035,-.23,.07,.045,.105,0xb19a76,false,.55);
    return;
  }
  b(0,.115,0,.165,.17,.30,core,true);
  b(0,.188,-.035,.13,.04,.22,pale);
  b(0,.206,.158,.121,.115,.122,core,true);
  b(0,.183,.24,.06,.044,.089,a.infected?0x987964:0xc2a276);
  b(0,.087,-.204,.15,.032,.24,core,false);
  for(const sign of [-1,1])b(sign*.059,.213,.186,.018,.025,.025,a.infected?0xc98769:0x1d201d);
  if(!dead&&a.height>.29){
    for(const sign of [-1,1]){
      const spread=.22+.025*flap;
      b(sign*spread,.115+flap*.085,-.04,.37,.036,.165,core,false,sign*.22);
      b(sign*(spread+.2),.115+flap*.17,-.102,.23,.027,.12,pale,false,sign*.52);
      if(!lowPower)b(sign*(spread+.05),.137+flap*.095,-.07,.15,.014,.053,pale,false,sign*.22);
      if(!lowPower)b(sign*(spread+.29),.115+flap*.22,-.143,.107,.026,.097,core,false,sign*.67);
    }
  }else{
    b(-.08,.111,-.051,.095,.07,.29,core,true);
    b(.08,.111,-.051,.095,.07,.29,core,true);
    b(-.04,.035,.044,.026,.068,.025,0x83614b);
    b(.04,.035,.044,.026,.068,.025,0x83614b);
  }
}
export function drawAnimals(){
  const view=world.player;
  for(const a of wildlife()){
    if(dist(a,view)>41)continue;
    if(world.floor>1&&atBuilding(a)===atBuilding(view)&&a.height<3)continue;
    if(a.kind==="dog")dog(a,a.variant,a.infected,false,a.hp<=0);
    else bird(a);
  }
  if(world.pet&&(!view.car||world.pet.waiting)&&dist(world.pet,view)<38
     &&(world.floor===1||atBuilding(world.pet)!==atBuilding(view)))dog(world.pet,0,false,true);
}
