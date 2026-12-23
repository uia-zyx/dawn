import {test,expect} from "vitest";
import {writeFileSync} from "node:fs";
import {sweepHull,vehicleHull,boxBounds,contactTravel,type Box2} from "../src/config/vehicleSweep";
import {collisionVelocity,longitudinalSpeed,dampChassis} from "../src/config/vehicleMotion";
import {waterPhysics,wheelHandling,rutGain,crush,repairPanels,impactPanel,emptyPanels} from "../src/config/vehiclePhysics";
import {bogStep,groundWetnessStep,mudDepth,vehicleSpec} from "../src/config/offroad";
import {fitSuspension,type Supports} from "../src/config/suspension";
import {drivingFuelLiters,spendFuel,transferFuel,tankLiters,fuelCanisterLiters} from "../src/config/fuelTransfer";
import {collisionBoundsCandidates} from "../src/engine/obstacleIndex";

const full=!!process.env.DAWN_AUDIT_PHYSICS_OUT||process.env.DAWN_AUDIT_PHYSICS_FULL==="1";
const count=full?53_001:512, TAU=2*Math.PI;
const rnd=(i:number,lane:number)=>{
 let n=Math.imul(i+1,0x9e3779b1)^Math.imul(lane+17,0x85ebca6b);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
};
const between=(i:number,l:number,lo:number,hi:number)=>lo+(hi-lo)*rnd(i,l);
type Point={x:number;z:number};
const rotate=(p:Point,a:number)=>({x:p.x*Math.cos(a)+p.z*Math.sin(a),z:-p.x*Math.sin(a)+p.z*Math.cos(a)});
const vertices=(a:Box2)=>{
 const corners=[[-a.halfW,-a.halfD],[a.halfW,-a.halfD],[a.halfW,a.halfD],[-a.halfW,a.halfD]];
 return corners.map(([x,z])=>{const p=rotate({x,z},a.angle);return{x:p.x+a.x,z:p.z+a.z};});
};
// Independent geometric oracle: construct world-space corners then project
// their intervals on edge normals, rather than using sweepHull's support formula.
const overlap=(a:Box2,b:Box2)=>{
 const pa=vertices(a),pb=vertices(b);
 for(const p of [pa,pb])for(let i=0;i<2;i++){
  const q=p[(i+1)%4],n={x:q.z-p[i].z,z:p[i].x-q.x};
  const u=pa.map(v=>v.x*n.x+v.z*n.z),v=pb.map(p=>p.x*n.x+p.z*n.z);
  if(Math.max(...u)<=Math.min(...v)+1e-8||Math.max(...v)<=Math.min(...u)+1e-8)return false;
 }
 return true;
};
const moved=(a:Box2,dx:number,dz:number,t:number)=>({...a,x:a.x+dx*t,z:a.z+dz*t});
const unit=(x:number)=>Number.isFinite(x)&&x>=-1e-10&&x<=1+1e-10;
const finite=(...x:number[])=>x.every(Number.isFinite);
const styles=["sedan","pickup","van"] as const;
type Row={cases:number;failures:number;firstFailures:number[];metrics:Record<string,number>};
const run=(fn:(i:number,m:Record<string,number>)=>boolean):Row=>{
 const row:Row={cases:0,failures:0,firstFailures:[],metrics:{}};
 for(let i=0;i<count;i++){
  row.cases++;
  if(!fn(i,row.metrics)){row.failures++;if(row.firstFailures.length<8)row.firstFailures.push(i);}
 }
 return row;
};
const add=(m:Record<string,number>,k:string,n=1)=>m[k]=(m[k]??0)+n;

test(`${count*5} diverse seeded physics scenarios: continuous contacts, motion, weather, suspension, fuel`,()=>{
 const began=performance.now();
 const report={
  sweptContacts:run((i,m)=>{
   const a=vehicleHull({x:0,z:0,angle:rnd(i,1)*TAU,panels:crush(emptyPanels(),"front",rnd(i,2)*19)});
   const b:Box2={x:between(i,3,-7,7),z:between(i,4,-7,7),angle:rnd(i,5)*TAU,
     halfW:between(i,6,.12,1.35),halfD:between(i,7,.10,2.4)};
   const dx=between(i,8,-10,10),dz=between(i,9,-10,10);
   const hit=sweepHull(a,b,dx,dz),started=overlap(a,b);
   if(started)add(m,"initiallyOverlapping");
   if(hit)add(m,"contacts");
   if(!started){
    // A sampled interval intersecting guarantees the continuous result
    // must find it. Conversely, any reported hit must reach actual
    // geometric intersection immediately after its first contact.
    let sampled=false;
    for(let k=1;k<=12;k++)if(overlap(moved(a,dx,dz,k/12),b)){sampled=true;break;}
    if(sampled&&!hit){add(m,"missedSample");return false;}
    if(hit&&!overlap(moved(a,dx,dz,Math.min(1,hit.time+1e-5)),b)&&hit.time<.99999){
      add(m,"falseContact");return false;
    }
    const progress=contactTravel(dx,dz,hit);
    if(overlap(moved(a,progress.dx,progress.dz,1),b)){add(m,"penetrationAfterTravel");return false;}
    // Former one-sided projection could reject legitimate diagonal movement;
    // compare the actual old bodyHit criterion on equivalent undamaged box
    // lengths as a diagnostic only, never as the new oracle.
    if(!hit){
      const ac=vehicleHull({x:0,z:0,angle:a.angle}),bc=vehicleHull({x:b.x,z:b.z,angle:b.angle});
      const old=sweepHull(ac,bc,dx,dz);
      const px=bc.x-ac.x,pz=bc.z-ac.z,s=Math.sin(ac.angle),c=Math.cos(ac.angle),da=bc.angle-ac.angle;
      const x=(px-dx)*c-(pz-dz)*s,z=(px-dx)*s+(pz-dz)*c;
      const approx=px*dx+pz*dz>0&&Math.abs(x)<.92+.91*Math.abs(Math.cos(da))+1.82*Math.abs(Math.sin(da))
       &&Math.abs(z)<1.82+1.82*Math.abs(Math.cos(da))+.91*Math.abs(Math.sin(da));
      if(approx&&!old)add(m,"legacyFalseBlocks");
    }
   }
   return !hit||finite(hit.time,hit.nx,hit.nz)&&unit(hit.time)&&Math.abs(Math.hypot(hit.nx,hit.nz)-1)<1e-8;
  }),
  rotationalConsistency:run((i,m)=>{
   const a:Box2={x:0,z:0,angle:rnd(i,1)*TAU,halfW:.92,halfD:2};
   const b:Box2={x:between(i,2,-6,6),z:between(i,3,-6,6),angle:rnd(i,4)*TAU,halfW:.95,halfD:1.9};
   const dx=between(i,5,-4,4),dz=between(i,6,-4,4),r=rnd(i,7)*TAU,shift={x:between(i,8,-1e5,1e5),z:between(i,9,-1e5,1e5)};
   const change=(p:Box2)=>{const v=rotate(p,r);return{...p,x:v.x+shift.x,z:v.z+shift.z,angle:p.angle+r}};
   const v=rotate({x:dx,z:dz},r),hit=sweepHull(a,b,dx,dz),rot=sweepHull(change(a),change(b),v.x,v.z);
   if(hit)add(m,"contacts");
   return !!hit===!!rot&&(!hit||!rot||Math.abs(hit.time-rot.time)<1e-7);
  }),
  motion:run((i,m)=>{
   const dt=between(i,1,.005,.1),speed=between(i,2,-25,25),throttle=between(i,3,-1,1),power=between(i,4,0,22),grade=between(i,5,-.4,.4),drag=between(i,6,.16,8);
   const next=longitudinalSpeed(speed,throttle,power,grade,drag,false,dt);
   const half=longitudinalSpeed(longitudinalSpeed(speed,throttle,power,grade,drag,false,dt/2),throttle,power,grade,drag,false,dt/2);
   const held=longitudinalSpeed(0,0,power,grade,drag,true,dt);
   const a=rnd(i,7)*TAU,nx=Math.cos(a),nz=Math.sin(a),vx=between(i,8,-25,25),vz=between(i,9,-25,25);
   const response=collisionVelocity(vx,vz,nx,nz,rnd(i,10)*.22);
   const energyDelta=response.vx**2+response.vz**2-vx**2-vz**2;
   if(held===0)add(m,"brakeHold");
   if(response.impact>0)add(m,"normalImpact");
   return finite(next,half,held,response.vx,response.vz)&&Math.abs(next-half)<1e-9&&held===0&&energyDelta<=1e-8
     && Math.abs(response.vx*(-nz)+response.vz*nx-(vx*(-nz)+vz*nx))<1e-8;
  }),
  wetTerrain:run((i,m)=>{
   const style=styles[i%3],dt=between(i,1,.01,.09),old=rnd(i,2),depth=between(i,3,0,2.4),moisture=rnd(i,4),rain=rnd(i,5);
   const dry=waterPhysics(0,0,old,dt,style),wet=waterPhysics(depth,depth,old,dt,style);
   const w=groundWetnessStep(moisture,rain,rnd(i,6),dt),soil=mudDepth({wet:i%2===0,edge:between(i,7,0,18),road:i%3===0?2:12,h:rnd(i,8)*5,patch:between(i,9,-1,1)},w);
   const bog=bogStep({sink:rnd(i,10),last:i%2?1:-1,release:0},soil,i%2?-1:1,between(i,11,0,8),vehicleSpec(style).grip,dt);
   const r=rutGain(soil,rnd(i,12),between(i,13,-12,12),rnd(i,14),dt),loss=wheelHandling(i%16);
   if(wet.stalled)add(m,"flooded");
   if(soil>.6)add(m,"deepMud");
   if(bog.sink>.79)add(m,"stuck");
   return [wet.waterlog,wet.power,wet.traction,wet.top,dry.waterlog,w,soil,bog.sink,loss.grip,loss.speed].every(unit)
     &&wet.power<=dry.power+1e-10&&wet.drag>=dry.drag&&finite(r,loss.drag)&&r>=0;
  }),
  fuelAndSuspension:run((i,m)=>{
   const style=styles[i%3],spec=vehicleSpec(style),percent=rnd(i,1)*100,stock=rnd(i,2)*60,cans=i%4;
   const f=transferFuel(spec.liters,percent,stock,cans);
   const before=tankLiters(spec.liters,percent)+stock+cans*fuelCanisterLiters;
   const after=tankLiters(spec.liters,f.tankPercent)+f.reserve+f.canisters*fuelCanisterLiters;
   const fuel=drivingFuelLiters(style,{meters:rnd(i,3)*10,seconds:rnd(i,4),throttle:rnd(i,5),mud:rnd(i,6),water:rnd(i,7),stalled:i%7===0});
   const remains=spendFuel(spec.liters,f.tankPercent,fuel);
   const supports=[8,9,10,11].map(l=>between(i,l,-1,1)) as unknown as Supports;
   const fit=fitSuspension(supports),mirrored=fitSuspension([supports[2],supports[3],supports[0],supports[1]]);
   const chassis=dampChassis({y:rnd(i,12),pitch:rnd(i,13),roll:rnd(i,14)}, {y:fit.average,pitch:fit.pitch,roll:fit.roll},.01667);
   const side=impactPanel(rnd(i,15)*TAU,between(i,16,-3,3),between(i,17,-3,3)),panels=crush(emptyPanels(),side,rnd(i,18)*25),fixed=repairPanels(panels,.2);
   if(f.amount>0)add(m,"refuels");
   if(i%7===0&&fuel!==0)return false;
   return Math.abs(before-after)<1e-7&&remains<=f.tankPercent&&remains>=0&&fuel>=0&&f.reserve<=60
     &&Math.abs(fit.roll+mirrored.roll)<1e-9&&Math.abs(fit.average-mirrored.average)<1e-9
     &&Math.abs(chassis.y-fit.average)<=.180001&&Math.abs(chassis.pitch-fit.pitch)<=.090001&&Math.abs(chassis.roll-fit.roll)<=.090001
     &&Object.values(fixed).every(unit)&&fixed[side]<=panels[side];
  })
 };
 const summary={suite:"physics",seed:"integer hash: 0x9e3779b1 / 0x85ebca6b",cases:Object.values(report).reduce((s,r)=>s+r.cases,0),
 failures:Object.values(report).reduce((s,r)=>s+r.failures,0),elapsedMs:performance.now()-began,report};
 console.log("Physics audit",JSON.stringify(summary));
 if(process.env.DAWN_AUDIT_PHYSICS_OUT)writeFileSync(process.env.DAWN_AUDIT_PHYSICS_OUT,JSON.stringify(summary,null,2));
 expect(summary.failures,JSON.stringify(report)).toBe(0);
},60_000);

test("bumper contacts a wall before centre penetration, glancing motion preserves tangential velocity",()=>{
 const car=vehicleHull({x:0,z:0,angle:0}),wall={x:0,z:4,angle:0,halfW:2,halfD:.15};
 const contact=sweepHull(car,wall,0,4)!;
 expect(contact.time).toBeCloseTo((4-.15-2.065)/4);
 expect(contactTravel(0,4,contact).dz).toBeCloseTo(1.765);
 expect(sweepHull(car,wall,5,0)).toBeNull();
 const v=collisionVelocity(8,3,1,0,.15);
 expect(v.vx).toBeCloseTo(-1.2);expect(v.vz).toBe(3);
 const touching={...car,z:2};
 expect(sweepHull(touching,wall,0,-.8)).toBeNull();
});
test("range broad phase does not miss obstacles at bin/chunk boundaries",()=>{
 const props=Array.from({length:300},(_,i)=>({x:between(i,1,-32,32),z:between(i,2,-32,32),w:between(i,3,.1,4),d:between(i,4,.1,4),type:"wall"}));
 const owner={};
 for(let i=0;i<(full?1000:120);i++){
  const car=vehicleHull({x:between(i,5,-32,32),z:between(i,6,-32,32),angle:rnd(i,7)*TAU}),dx=between(i,8,-.4,.4),dz=between(i,9,-.4,.4),b=boxBounds(car,dx,dz);
  const candidates=collisionBoundsCandidates(owner,props,b.minX,b.minZ,b.maxX,b.maxZ);
  expect(props.every(p=>!sweepHull(car,{x:p.x,z:p.z,angle:0,halfW:p.w/2,halfD:p.d/2},dx,dz)||candidates.includes(p))).toBe(true);
 }
});

test("a stalled engine preserves the exact stored fuel percentage",()=>{const p=99.45401281721014;expect(spendFuel(48,p,0)).toBe(p);expect(spendFuel(48,p,.001)).toBeLessThan(p);});
