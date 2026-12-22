import { world as w } from "../engine/state";
import { aim } from "../engine/render";
import { obstacleAt } from "../engine/collision";
import { shore } from "../engine/region";
import { dist } from "../engine/math";
import { disarmed } from "./episode";
import { startBrush } from "./grassAction";
import { notify } from "./hud";
import { save } from "./save";
import { noise } from "./audio";
import { killZombie } from "./infected";
import { hurtPlayer } from "./player";
import { survivorFloor,wound } from "./survivors";

// An abstract game item, no recipe or real-world simulation. Target points
// are picked in the game's existing projection; walls stop the throw.
export function throwIncendiary(mx:number,my:number){
  const p=w.player;
  if(disarmed()||p.car||w.floor!==1||w.lift)return notify("Коктейль доступен пешком после аварии");
  if(!w.supplies.molotov)return notify("В рюкзаке нет коктейлей");
  if(w.fires.filter(f=>f.brush&&f.until>w.elapsed).length>=2)return notify("Дождитесь, пока огонь погаснет");
  const t=aim(mx,my),n=dist(t,p);
  if(!Number.isFinite(n)||n<2.8)return notify("Выберите точку дальше");
  const dx=(t.x-p.x)/n,dz=(t.z-p.z)/n;
  let to={x:p.x,z:p.z};
  for(let i=.5;i<=Math.min(11,n);i+=.5){
    const q={x:p.x+dx*i,z:p.z+dz*i};
    if(obstacleAt(q.x,q.z,.2,1))break;
    to=q;
  }
  if(dist(to,p)<2)return notify("Броску мешает препятствие");
  if(shore(to.x,to.z)<0)return notify("В этой точке вода");
  w.supplies.molotov--;
  const start=w.elapsed+.65;
  w.fires.push({...to,origin:{x:p.x,z:p.z},start,until:start+10,brush:true,ignited:false});
  notify("Коктейль брошен");save();
}
export function updateIncendiary(dt:number){
  const tick=Math.floor(w.elapsed)!==Math.floor(w.elapsed-dt);
  for(const f of w.fires){
    if(!f.origin||f.start===undefined||w.elapsed<f.start||w.elapsed>=f.until)continue;
    if(!f.ignited){
      f.ignited=true;
      startBrush(f);
      noise(.33,.11);
      notify("Огонь · трава обугливается");save();
    }
    if(!tick)continue;
    const wet=shore(f.x,f.z)<0;
    if(wet)continue;
    const onFire=(q:{x:number;z:number})=>
      f.cells?.length ? f.cells.some(c=>w.elapsed-c.born<4&&dist(c,q)<.85) : dist(f,q)<1.9;
    if(w.floor===1&&!w.player.car&&onFire(w.player))hurtPlayer(5);
    for(const z of w.zombies)if(z.hp>0&&onFire(z)){
      z.hp-=11; if(z.hp<=0)killZombie(z);
    }
    for(const s of w.people)if(s.hp>0&&survivorFloor(s)===1&&onFire(s))wound(s,7,!s.hostile);
  }
}
