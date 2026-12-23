"""Live browser proof of the full bumper contact on a generated game scene.
Uses Vite dev modules for temporary test fixtures, no shipping debug API.
Start Vite, then invoke this test with DAWN_CHROMIUM and DAWN_TEST_URL."""
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(viewport={"width":960,"height":540});p.set_default_timeout(100000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}""")
 p.goto(os.getenv("DAWN_TEST_URL","http://127.0.0.1:5198/?renderer=webgl"))
 p.fill(".seed input","dawn");p.click("#start");s=raw_save(p);s.pop("episode",None)
 s["player"].update(x=-2064,z=-336,hp=100,car=-1,invincible=100)
 s.update(people=[],zombies=[],cars=[],fires=[],dayTime=13.2,weatherIndex=0,front=0,weatherTime=999,groundWetness=0,elapsed=9,floor=1,lift=0)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 p.evaluate("""async()=>{
  const [{world},{createCar},{chunks},{vehicleHull,sweepHull},{invalidateObstacleIndex},{terrain,elevation}]=await Promise.all([
   import('/src/engine/state.ts'),import('/src/systems/vehicles.ts'),import('/src/engine/world.ts'),
   import('/src/config/vehicleSweep.ts'),import('/src/engine/obstacleIndex.ts'),import('/src/engine/region.ts')]);
  window.proof={world,createCar,chunks,vehicleHull,sweepHull,invalidateObstacleIndex,elevation};
 }""")
 def setup(wall):
  return p.evaluate("""wall=>{
   const {world,createCar,chunks,invalidateObstacleIndex,elevation}=proof;
   const x=-2064,z=-336;
   world.cars=[];world.people=[];world.zombies=[];world.player.invincible=100;
   for(const chunk of chunks.values()){chunk.objects=chunk.objects.filter(o=>!o.id.startsWith('sweep-proof-'));invalidateObstacleIndex(chunk);}
   const car=createCar(x,z,0x457568,Math.PI/2,'pickup');world.player.car=car;world.player.x=x;world.player.z=z;
   let target;
   if(wall){
    const chunk=chunks.get(Math.floor((x+10)/32)+','+Math.floor(z/32));
    if(!chunk)throw Error('test chunk not streamed');
    target={x:x+10,z,w:.26,d:7,height:2,hp:5000,maxHp:5000,type:'wall',floor:1,color:0x92918a,id:'sweep-proof-wall',chunk};
    chunk.objects.push(target);chunk.dirty=true;invalidateObstacleIndex(chunk);
   }else target=createCar(x+10,z,0x9b4332,.4,'sedan');
   window.target=target;window.testCar=car;window.initialTargetHP=target.hp;
   return {x,z,ground:elevation(x,z),targetX:target.x,targetZ:target.z};
  }""",wall)
 for wall in (False,True):
  setup(wall)
  p.keyboard.down("w")
  try:
   p.wait_for_function("testCar.x>-2060 && target.hp<initialTargetHP",timeout=90000)
  finally:p.keyboard.up("w")
  p.keyboard.down("space");p.wait_for_timeout(300);p.keyboard.up("space")
  state=p.evaluate("""()=>{
    const {vehicleHull}=proof,a=vehicleHull(testCar),b=target.type==='wall'?{x:target.x,z:target.z,angle:0,halfW:target.w/2,halfD:target.d/2}:vehicleHull(target);
    const reach=box=>Math.abs(Math.cos(box.angle))*box.halfW+Math.abs(Math.sin(box.angle))*box.halfD;
    const axes=c=>[{x:Math.cos(c.angle),z:-Math.sin(c.angle)},{x:Math.sin(c.angle),z:Math.cos(c.angle)}];
    const project=(c,n)=>{const [u,v]=axes(c);return c.halfW*Math.abs(u.x*n.x+u.z*n.z)+c.halfD*Math.abs(v.x*n.x+v.z*n.z)};
    const depth=Math.min(...[...axes(a),...axes(b)].map(n=>project(a,n)+project(b,n)-Math.abs((b.x-a.x)*n.x+(b.z-a.z)*n.z)));
    return {travel:testCar.x+2064,gap:b.x-reach(b)-(a.x+reach(a)),depth,bodyHP:testCar.hp,targetHP:target.hp,speed:testCar.speed,normalZ:testCar.z};}""")
  # Facing east, the entire bumper (not the car centre) stops at the object.
  # Damage deforms the bumper, increasing the post-impact separation.
  assert 3<state["travel"]<9 and state["depth"]<.07 and state["bodyHP"]<160 and abs(state["speed"])<4,state
  print("PASS actual", "wall" if wall else "angled vehicle",state,flush=True)
 assert not errors,errors
 b.close()
