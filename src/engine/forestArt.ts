import { foliagePigment } from "../config/artDirection";
import { sample } from "./scenery";
export type Vec = readonly [number,number,number];
export type Stem = Readonly<{a:Vec;b:Vec;start:number;end:number;tint:number;tile:13|14}>;
export const woodSides = (low:boolean) => low?4:5;

// UVs are deliberately inset so adjacent atlas slots never bleed into bark
// on distant mip levels. The tube follows the actual leaned branch axis.
export function stemMesh(stem:Stem,sides:number){
  const pos:number[]=[],normals:number[]=[],uv:number[]=[],indices:number[]=[];
  const [dx,dy,dz]=stem.b.map((v,i)=>v-stem.a[i]);
  const length=Math.hypot(dx,dy,dz)||1;
  const ax=dx/length,ay=dy/length,az=dz/length;
  const horizontal=Math.hypot(ax,az);
  const x:Vec=horizontal>.001?[az/horizontal,0,-ax/horizontal]:[1,0,0];
  const z:Vec=[x[1]*az-x[2]*ay,x[2]*ax-x[0]*az,x[0]*ay-x[1]*ax];
  for(let ring=0;ring<2;ring++)for(let n=0;n<=sides;n++){
    const turn=n*Math.PI*2/sides,a=Math.cos(turn),b=Math.sin(turn);
    const radius=ring?stem.end:stem.start, center=ring?stem.b:stem.a;
    const nx=x[0]*a+z[0]*b,ny=x[1]*a+z[1]*b,nz=x[2]*a+z[2]*b;
    pos.push(center[0]+radius*nx,center[1]+radius*ny,center[2]+radius*nz);
    normals.push(nx,ny,nz);
    uv.push(.022+.956*n/sides,ring?.024:.973);
  }
  for(let n=0;n<sides;n++){
    const a=n,b=n+1,c=n+sides+1,d=c+1;
    indices.push(a,b,c,b,d,c);
  }
  return {pos,normals,uv,indices};
}

const gray=(n:number)=>{const a=foliagePigment(n);return `rgb(${a},${a},${a})`;};
export function drawForestAtlas(ctx:CanvasRenderingContext2D,size:number){
  const section=(slot:number,draw:()=>void)=>{
    ctx.save();ctx.translate(slot*size,0);
    ctx.beginPath();ctx.rect(2,2,124,124);ctx.clip();
    draw();ctx.restore();
  };
  const rand=(a:number,b:number,c=77)=>sample(0x7143cb,a,b,c);
  const stroke=(x:number,y:number,ex:number,ey:number,width:number,light:number)=>{
    ctx.strokeStyle=gray(light);ctx.lineWidth=width;ctx.beginPath();
    ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();
  };
  const leaf=(x:number,y:number,len:number,w:number,angle:number,tone:number,serrated:boolean)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const shade=ctx.createLinearGradient(0,-w,0,w);
    shade.addColorStop(0,gray(tone-22));shade.addColorStop(.47,gray(tone+17));shade.addColorStop(1,gray(tone-8));
    ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(-len,0);
    ctx.quadraticCurveTo(-len*.48,-w*.94,len*.09,-w);
    if(serrated){ctx.lineTo(len*.21,-w*1.12);ctx.lineTo(len*.44,-w*.66);}
    ctx.quadraticCurveTo(len*.72,-w*.60,len,0);
    ctx.quadraticCurveTo(len*.52,w*.77,len*.01,w*.94);
    if(serrated){ctx.lineTo(-len*.17,w*1.05);ctx.lineTo(-len*.31,w*.72);}
    ctx.quadraticCurveTo(-len*.72,w*.61,-len,0);
    ctx.fill();
    if(len>3.7){
      stroke(-len*.79,0,len*.81,0,.60,tone+15);
      for(const s of [-1,1])for(let q=0;q<3;q++)
        stroke(-len*.36+q*len*.29,0,len*(-.16+q*.29),s*w*(.64-q*.13),.38,tone+9);
    }
    ctx.restore();
  };
  for(const slot of [0,9])section(slot,()=>{
    const seed=slot===0?127:947;
    // Groups of overlapping twigs rather than a uniform solid disk.
    for(let b=0;b<19;b++){
      const a=b*2.399963,reach=(b<5?17:44)*(.61+rand(seed,b)*.59);
      const cx=64+Math.cos(a)*reach,cy=64+Math.sin(a)*reach;
      const ma=4.8+rand(seed,b,13)*4.7;
      stroke(64+(cx-64)*.4,64+(cy-64)*.45,cx,cy,1.3,136);
      for(let f=0;f<18;f++){
        const d=1.5+rand(b+seed,f,29)*15.2,phi=f*2.399963;
        leaf(cx+Math.cos(phi)*d,cy+Math.sin(phi)*d,ma*(.43+rand(b,f)*.56),
          ma*(slot===9?.32:.46)*(.72+rand(f,b,93)*.56),phi+a*.31,
          166+rand(f+seed,b,51)*77+Math.min(12,b*.7),slot===9);
      }
    }
  });
  for(const slot of [1,10])section(slot,()=>{
    const seeds=slot===1?661:322;
    ctx.translate(64,64);
    for(let arm=0;arm<13;arm++){
      ctx.save();ctx.rotate(arm*Math.PI*2/13+(rand(arm,seeds)-.5)*.51);
      const length=32+rand(arm,seeds,31)*25;
      stroke(-4,0,length,0,2.4,148);
      for(let k=0;k<19;k++){
        const along=2+k*length/20,spread=(1-k/21)*(4+rand(k,arm+seeds,47)*(slot===1?17:12));
        let tone=158+rand(k+seeds,arm,61)*81;
        for(const s of [-1,1]){
          stroke(along,0,along+spread*.64,s*spread,1.45,tone);
          for(let j=0;j<3;j++)
            stroke(along+j*1.1,s*j*spread*.22,along+spread*.81+j*.6,s*spread*(.64+j*.13),.75,tone+11);
          tone-=10;
        }
      }
      ctx.restore();
    }
  });
  section(11,()=>{
    for(let sprig=0;sprig<9;sprig++){
      const angle=sprig*2.399963+.17*rand(sprig,730);
      ctx.save();ctx.translate(64,69);ctx.rotate(angle);
      const length=35+rand(sprig,461)*21;
      stroke(0,0,length,0,1.6,179);
      for(let n=0;n<11;n++){
        const d=6+n*(length-8)/11;
        for(const side of [-1,1]){
          const len=2.2+(1-n/12)*(5+rand(sprig,n)*6);
          leaf(d,side*len*.55,len,len*.234,side*(.66+.37*(1-n/11)),183+rand(sprig,n,1)*58,true);
        }
      }
      ctx.restore();
    }
  });
  section(12,()=>{
    for(let i=0;i<78;i++){
      const a=i*2.399963,d=51*Math.sqrt(rand(i,490));
      leaf(64+Math.cos(a)*d,63+Math.sin(a)*d,3+rand(i,294)*6.8,1.9+rand(i,736)*3.2,
        a*1.43,138+rand(i,729)*87,i%2===0);
    }
  });
  // One loose leaf, shared by ground litter and the animated leaf batch.
  section(15,()=>{
    leaf(62,60,47,26,-.32,225,true);
    stroke(7,81,22,74,2.8,171);
    for(let i=0;i<16;i++){
      const side=i%2?1:-1,d=rand(i,119)*48;
      const x=34+d,y=59+side*rand(i,829)*12;
      ctx.fillStyle=gray(176+rand(i,739)*38);
      ctx.beginPath();ctx.ellipse(x,y,1+rand(i,94)*2,rand(i,12)+.43,-.32,0,Math.PI*2);ctx.fill();
    }
  });
  for(const slot of [13,14])section(slot,()=>{
    const birch=slot===14;
    const bar=ctx.createLinearGradient(0,0,128,0);
    for(const [p,l] of [[0,190],[.16,219],[.3,177],[.49,228],[.68,184],[.85,217],[1,190]])
      bar.addColorStop(p,gray(l+(birch?12:0)));
    ctx.fillStyle=bar;ctx.fillRect(0,0,128,128);
    for(let i=0;i<(birch?83:125);i++){
      const x=rand(slot+i,32)*128,y=rand(i,98)*128;
      const len=(birch?4:14)+rand(i,602)*(birch?18:62);
      stroke(x,y,x+(birch?len:rand(i,28)*8-4),y+(birch?(rand(i,4)-.5)*7:len),
        .7+rand(i,31)*(birch?2.8:3.1),birch?78+rand(i,88)*81:96+rand(i,86)*103);
      if(!birch)stroke(x+2,y,x+1,y+len*.62,.85,238);
    }
    for(let i=0;i<7;i++){
      const x=rand(slot,i)*128,y=rand(i,23)*128;
      ctx.strokeStyle=gray(birch?99:129);ctx.lineWidth=1.1;ctx.beginPath();
      ctx.ellipse(x,y,2.5+rand(i,5)*4,4+rand(i,7)*7,.37,0,Math.PI*2);ctx.stroke();
    }
  });
}
