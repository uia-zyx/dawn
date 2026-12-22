import type { Point } from "./types";
import type { CityPlan, CityPark, CityStreet } from "./urbanPlan";
export type AuthoredProp=Point&{type:string;w:number;d:number;height:number;color:number};
type Template={name:string; props:AuthoredProp[]; paths:Point[][]};
const pt=(x:number,z:number)=>({x,z});
const object=(type:string,x:number,z:number,w:number,d:number,height:number,color:number):AuthoredProp=>({type,x,z,w,d,height,color});
// Deliberately different compositions, authored in metres, not random props
// on a square grid. Routes leave open space for pedestrians.
const market:Template={name:"Старый рынок",paths:[[pt(-16,-11),pt(-9,-7),pt(-5,-1),pt(-8,6),pt(-16,11)],
 [pt(-8,6),pt(1,11),pt(11,14),pt(16,12)],[pt(-5,-1),pt(4,-9),pt(11,-16)]],
 props:[
 object("marketBooth",-11,-10,3.8,2.1,2.8,0x964f3f),
 object("marketBooth",-12,-3,3.6,2.1,2.7,0x5c7e72),
 object("marketBooth",-12,5,3.7,2.1,2.7,0xb19a59),
 object("marketBooth",1,-12,4.2,2.35,2.9,0x885b4a),
 object("marketBooth",-11,13,3.2,2.05,2.7,0x747c67),
 object("urbanClock",-4,12,1.05,1,4.35,0x49615e),
 object("bench",-15,2,1.5,.6,.58,0x77583e),
 object("parkLamp",-2,-7,.16,.16,4.1,0x48494a),
 object("urbanPlanter",3,-15,2.2,1.2,.62,0x8c8275),
 object("urbanPlanter",-4,14,2.2,1.3,.62,0x8c8275)]};
const waterfront:Template={name:"Сквер речников",paths:[[pt(-16,4),pt(-8,0),pt(-4,-6),pt(6,-8),pt(16,-4)],
 [pt(-8,0),pt(-4,8),pt(4,11),pt(12,7),pt(16,11)],[pt(-4,-6),pt(-8,-16)]],
 props:[object("civicFountain",3,1,6,6,1.4,0xaaa79a),object("bench",-7,-3,1.65,.6,.58,0x87694a),
 object("bench",10,2,1.65,.6,.58,0x87694a),object("bench",-1,7,1.65,.6,.58,0x87694a),
 object("parkLamp",-10,-6,.16,.16,4.2,0x4a524b),object("parkLamp",13,-9,.16,.16,4.2,0x4a524b),
 object("tree",-13,-11,.7,.7,5.1,0xa27348),object("tree",12,12,.7,.7,5.3,0xa27348),
 object("urbanPlanter",7,-13,2.2,1.26,.62,0x8b8576)]};
const transit:Template={name:"Сад трамвайщиков",paths:[[pt(-16,-12),pt(-7,-8),pt(0,0),pt(9,4),pt(16,13)],
 [pt(0,0),pt(-7,8),pt(-4,16)],[pt(9,4),pt(13,-6),pt(16,-10)]],
 props:[object("transitShelter",1,-11,6.8,2.6,3,0x47726d),
 object("urbanClock",7,-9,1,1,4.35,0x4b615c),object("bench",-9,3,1.6,.6,.58,0x735440),
 object("bench",4,10,1.6,.6,.58,0x735440),object("tree",-12,11,.7,.7,5.1,0xa27348),
 object("tree",12,12,.7,.7,4.8,0xa27348),object("parkLamp",-11,-4,.16,.16,4.2,0x48494a)]};
const memorial:Template={name:"Площадь памяти",paths:[[pt(-16,10),pt(-8,7),pt(0,7),pt(9,4),pt(16,-1)],
 [pt(0,7),pt(-3,-6),pt(-10,-16)],[pt(9,4),pt(13,16)]],
 props:[object("memorial",0,-3,4.6,3.8,5.8,0x8f8475),object("urbanPlanter",-7,-6,2.4,1.5,.72,0x777a72),
 object("urbanPlanter",7,-6,2.4,1.5,.72,0x777a72),object("bench",-11,2,1.6,.6,.58,0x846349),
 object("parkLamp",11,-4,.16,.16,4.2,0x4a524b),object("tree",-12,-10,.7,.7,5,0xa27348),
 object("tree",12,11,.7,.7,4.9,0xa27348)]};
const garden:Template={name:"Сад медсанчасти",paths:[[pt(-16,0),pt(-7,-3),pt(-2,1),pt(7,7),pt(16,8)],
 [pt(-2,1),pt(1,-8),pt(5,-16)],[pt(7,7),pt(4,16)]],
 props:[object("transitShelter",-9,-10,4.7,2.5,2.7,0x82948b),object("bench",-6,6,1.7,.6,.58,0x77583e),
 object("bench",10,1,1.7,.6,.58,0x77583e),object("urbanPlanter",5,-7,3,1.5,.68,0x8b8576),
 object("tree",-13,12,.8,.8,4.6,0xa27348),object("tree",13,-12,.7,.7,5.1,0xa27348),
 object("parkLamp",1,9,.16,.16,4.1,0x48494a),
 object("playgroundSwing",-5,10,.12,.12,2.65,0x4d7864)]};
const templates:Record<string,Template>={"0,0":market,"-1,0":waterfront,"0,-1":transit,"1,0":memorial,"0,1":garden};
const townTemplates:Record<string,Template>={
  municipal:{name:"Районная площадь",paths:[[pt(-16,1),pt(-5,1),pt(-4,-9),pt(-4,-16)],[pt(-5,1),pt(4,5),pt(16,6)],[pt(4,5),pt(6,16)]],
    props:[object("civicColumn",3,-5,2.1,2.0,5.6,0x9c8468),object("bench",-10,-4,1.5,.57,.6,0x83634b),
      object("parkLamp",-10,4,.16,.16,4.0,0x48494a),object("urbanPlanter",8,0,2.4,1.3,.65,0x88816e)]},
  rail:{name:"Станционная площадь",paths:[[pt(-16,8),pt(-6,6),pt(0,0),pt(6,-4),pt(16,-4)],[pt(0,0),pt(0,10),pt(7,16)]],
    props:[object("transitShelter",1,-9,6.9,2.6,3,0x64716e),object("railSignal",8,-8,2.1,2.0,5.6,0x9b7758),
      object("streetSign",-8,-1,.4,.32,2.2,0x596c74),object("bench",9,4,1.65,.62,.56,0x816240),object("parkLamp",-7,7,.16,.16,4.1,0x4c4946)]},
  water:{name:"Речной причал",paths:[[pt(-16,8),pt(-8,7),pt(-6,1),pt(2,-4),pt(16,-6)],[pt(2,-4),pt(5,3),pt(13,13)]],
    props:[object("waterStand",-3,-6,2.1,2.0,5.6,0x69837a),object("bench",1,5,1.56,.60,.59,0x887754),
      object("streetSign",9,-9,.36,.33,1.98,0x628382),object("tree",-10,-9,.65,.65,4.7,0xa88a52),
      object("urbanPlanter",10,8,2.1,1.2,.56,0x8e8d80)]},
  garden:{name:"Школьный двор",paths:[[pt(-16,4),pt(-8,4),pt(-4,1),pt(3,4),pt(16,7)],[pt(-4,1),pt(-5,-6),pt(-5,-16)]],
    props:[object("playTower",4,-6,2.54,2.46,3.15,0xa1825c),object("playgroundSwing",9,-5,.12,.12,2.5,0x51736b),
      object("sportHoopP",3,10,.29,.30,3.35,0x516660),object("urbanBin",-8,1,.46,.44,.81,0x5d6e63),
      object("gardenPergola",-8,-7,2.1,2.0,5.6,0x728457)]},
  industry:{name:"Заводская проходная",paths:[[pt(-16,6),pt(-7,4),pt(-1,4),pt(8,0),pt(16,0)],[pt(-1,4),pt(1,11),pt(1,16)]],
    props:[object("industrialFrame",0,-6,2.1,2.0,5.6,0x936b4d),object("baseShed",8,-8,4.6,4.9,2.58,0x76776d),
      object("streetSign",-7,0,.37,.31,2.06,0x756c57),object("urbanBin",6,6,.45,.44,.81,0x696556),
      object("bench",-9,6,1.7,.58,.58,0x806f58)]},
  glass:{name:"Торговый пассаж",paths:[[pt(-16,0),pt(-9,0),pt(-5,4),pt(4,4),pt(16,10)],[pt(-5,4),pt(-3,-8),pt(-1,-16)]],
    props:[object("glassPavilion",6,-6,2.1,2.0,5.6,0x648386),object("marketBooth",1,-7,3.9,2.3,2.8,0xb18a6c),
     object("marketBooth",9,1,3.2,2.25,2.65,0x718476),object("parkLamp",-8,2,.15,.15,4.2,0x515e5c),
     object("urbanClock",-7,8,1.05,1,4.35,0x577673)]},
};
export type AuthoredDistrict=Point&{name:string;radius:number;paths:Point[][];props:AuthoredProp[];street:boolean};
const equal=(a:Point,b:Point)=>a.x===b.x&&a.z===b.z;
const between=(p:Point,s:CityStreet)=>p.x>=Math.min(s.a.x,s.b.x)&&p.x<=Math.max(s.a.x,s.b.x)
 &&p.z>=Math.min(s.a.z,s.b.z)&&p.z<=Math.max(s.a.z,s.b.z)&&
 (s.a.x===s.b.x||s.a.z===s.b.z)&&!equal(p,s.a)&&!equal(p,s.b);
const split=(edges:CityStreet[], target:Point)=>{
  const i=edges.findIndex(s=>between(target,s));
  if(i<0)return false;
  const s=edges[i];edges.splice(i,1,{...s,b:target},{...s,a:target});return true;
};
// Old buildings / old office access points are never relocated. Only selected
// open parks are replaced by authored compositions. Road joins use actual
// split graph nodes; saves remain world coordinates in the same city.
export function authorDistrict(plan:CityPlan,shore:(x:number,z:number)=>number,oldRoad:(x:number,z:number)=>number,
 existing:readonly (Point&{radius:number})[]) {
  const tpl=plan.kind==="town"?townTemplates[plan.identity.id]:templates[plan.id];
  if(!tpl)return;
  const absolute=(p:Point,q:Point)=>({x:p.x+q.x,z:p.z+q.z});
  const candidates=plan.parks.filter(p=>{
    return [...existing,...plan.lots].every(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.z-p.z))>=s.radius+17)
      &&[-15,0,15].every(dx=>[-15,0,15].every(dz=>shore(p.x+dx,p.z+dz)>1.4));
  }).sort((a,b)=>Math.hypot(a.x-plan.hub.x,a.z-plan.hub.z)-Math.hypot(b.x-plan.hub.x,b.z-plan.hub.z));
  const lane=(p:CityPark)=>{
    const points=[pt(8,25),pt(8,9),pt(17,9),pt(17,-4),pt(25,-4)].map(q=>absolute(p,q));
    if(!plan.streets.some(s=>between(points[0],s))||!plan.streets.some(s=>between(points.at(-1)!,s)))return;
    if(!points.slice(1).every((b,i)=>{
      const a=points[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z));
      for(let j=0;j<=n;j++){
        const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;
        if(shore(x,z)<2.4||[...existing,...plan.lots].some(s=>Math.max(Math.abs(s.x-x),Math.abs(s.z-z))<s.radius+5.9))return false;
      }
      return true;
    }))return;
    return points;
  };
  // The market can be placed at one of several dry parks, preferring a
  // connected crooked service road rather than the generic rectangular grid.
  let p=(plan.id==="0,0"?candidates.find(q=>lane(q)):undefined)??candidates[0];
  if(!p&&plan.kind==="town"){
    // Some compact towns lack a full-size park. Adapt a vacant square
    // without moving its streets or converting an occupied housing plot.
    const options=Object.values(plan.blocks).filter(b=>b.use==="plaza"&&
      [...existing,...plan.lots].every(s=>Math.max(Math.abs(s.x-b.x),Math.abs(s.z-b.z))>=s.radius+13.8)
      &&[-12,0,12].every(dx=>[-12,0,12].every(dz=>shore(b.x+dx,b.z+dz)>1.55)));
    const block=options.sort((a,b)=>Math.hypot(a.x-plan.hub.x,a.z-plan.hub.z)-Math.hypot(b.x-plan.hub.x,b.z-plan.hub.z))[0];
    if(block){
      p={x:block.x,z:block.z,radius:12.5,name:tpl.name};
      block.park=p;
      block.use="promenade";
      plan.parks.push(p);
    }
  }
  if(!p)return;
  const road=plan.id==="0,0"?lane(p):undefined;
  if(road){
    split(plan.streets,road[0]);split(plan.streets,road.at(-1)!);
    for(let i=1;i<road.length;i++)plan.streets.push({a:road[i-1],b:road[i],main:false});
  }
  p.name=tpl.name;
  const scale=p.radius<15?.79:1;
  const props=tpl.props.map(q=>({...q,...absolute(p,{x:q.x*scale,z:q.z*scale})})).filter(q=>
    shore(q.x,q.z)>1.4 && oldRoad(q.x,q.z)>1 &&
    (!road||road.slice(1).every((b,i)=>segmentDistance(q,road[i],b)>5.9+Math.max(q.w,q.d)*.5)));
  plan.authored={x:p.x,z:p.z,radius:p.radius,name:tpl.name,
    paths:tpl.paths.map(line=>line.map(q=>absolute(p,{x:q.x*scale,z:q.z*scale}))),props,street:!!road};
}
function segmentDistance(p:Point,a:Point,b:Point){
  const x=b.x-a.x,z=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
  return Math.hypot(p.x-a.x-x*t,p.z-a.z-z*t);
}
export function authoredPath(d:AuthoredDistrict,x:number,z:number) {
  // A stone apron surrounds landmarks instead of stalls sitting in grass.
  if(d.props.some(p=>["marketBooth","civicFountain","memorial","transitShelter","baseShed","playTower","glassPavilion","industrialFrame"].includes(p.type)&&
    Math.abs(x-p.x)<p.w*.5+1.25&&Math.abs(z-p.z)<p.d*.5+1.25))return true;
  return d.paths.some(line=>line.slice(1).some((b,i)=>segmentDistance({x,z},line[i],b)<1.55));
}
