import {scaleColor} from "./polish";
export type VoxelPiece=Readonly<{
  x:number;y:number;z:number;w:number;h:number;d:number;color:number;skin?:boolean;
}>;
export type VoxelHeadLook=Readonly<{
  skin:number;hair:number;cut:number;face:number;cap?:number;beard?:boolean;
  infected?:boolean;wear?:number;hero?:boolean;
}>;

/** Authored head kit in metres around the face centre. Real block geometry,
 * with a single contiguous head and silhouette-defining hair geometry.
 * Eyes and clothing seams are geometric accents, not speckles on the skin.
 */
export function voxelHead(look:VoxelHeadLook,detail:boolean):VoxelPiece[]{
  const {skin,hair,cut,cap}=look;
  const f=look.face,w=.36*f,d=.344;
  const result:VoxelPiece[]=[];
  const piece=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,skin=false)=>
    result.push({x,y,z,w,h,d,color,skin});
  piece(0,0,.025,w,.36,d,skin,true);
  // A contiguous jaw, not the floating rounded chin from the former rig.
  piece(0,-.139,.037,w*.86,.102,d*.90,scaleColor(skin,.95),true);
  if(detail){
    for(const side of [-1,1]){
      piece(side*(w*.5+.013),-.045,.01,.044,.094,.084,scaleColor(skin,.93),true);
      piece(side*w*.239,.033,.20,.044,.031,.019,look.infected?0x53504a:0x303435);
      piece(side*w*.239,.070,.197,.073,.018,.02,scaleColor(hair,.84));
    }
    piece(0,-.027,.211,.047,.067,.038,scaleColor(skin,1.08),true);
    piece(0,-.108,.194,.083,.018,.020,scaleColor(skin,look.infected?.59:.70));
    if(look.beard)piece(0,-.122,.182,w*.74,.105,.044,scaleColor(hair,1.03));
    if(look.infected&&(look.wear??0)>.64){
      piece(w*.34,-.045,.198,.056,.053,.019,scaleColor(skin,.73));
      piece(-w*.27,.143,.199,.051,.041,.016,scaleColor(skin,.80));
    }
  }
  if(cut!==4||cap!==undefined){
    piece(0,.154,-.01,w+.021,.124,d+.024,hair);
    piece(0,.005,-.132,w+.018,cut===3?.279:.181,.09,hair);
    for(const side of [-1,1]){
      piece(side*(w*.49),.079,-.04,.057,cut===3?.222:.147,.213,hair);
    }
    if(cap===undefined){
      if(cut===2){
        piece(-w*.22,.204,.062,w*.51,.074,.202,scaleColor(hair,1.10));
        piece(-w*.23,.111,.160,w*.49,.083,.061,hair);
      }else if(cut===3){
        piece(-w*.26,-.086,-.14,w*.49,.247,.118,hair);
      }else if(detail){
        piece(w*.18,.203,-.023,w*.4,.031,.216,scaleColor(hair,1.12));
      }
    }
  }
  if(cap!==undefined){
    const brim=scaleColor(cap,.84);
    piece(0,.226,-.012,w+.094,.102,d+.084,cap);
    piece(0,.174,.149,w+.077,.043,.202,brim);
    if(detail){
      piece(0,.281,-.012,w*.72,.015,d*.70,scaleColor(cap,1.09));
      if(look.hero)piece(0,.22,.205,.087,.044,.020,0xa5a17e);
    }
  }
  return result;
}
