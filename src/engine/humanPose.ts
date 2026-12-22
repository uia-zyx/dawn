/** Visual-only animation. Simulation, hitboxes and weapon timing still belong to gameplay. */
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const ease=(n:number)=>{const x=clamp(n);return x*x*(3-2*x);};
export const approachPose=(from:number,to:number,dt:number,rate:number)=>
  mix(from,to,1-Math.exp(-rate*Math.max(0,dt)));
export const meleePoseDuration=.42;
interface VisualPoseState {
  move:number;run:number;low:number;swim:number;aim:number;strafe:number;forward:number;
  phase:number;meleeAt?:number;hurtAt?:number;
}
const poses=new WeakMap<object,VisualPoseState>();
export function poseState(entity:object){
  let state=poses.get(entity);
  if(!state){
    state={move:0,run:0,low:0,swim:0,aim:0,strafe:0,forward:1,phase:0};
    poses.set(entity,state);
  }
  return state;
}
interface Input {
  time:number; phase:number; move:number; run:number; low:number; swim:number;
  strafe:number; forward:number; aim:number;
  reload:number; melee:number; hit:number; recoil:number; health:number;
}
export function humanPose(i:Input){
  const injured=ease((42-i.health)/36);
  const amplitude=i.move*mix(.24,.43,i.run)*mix(1,.7,i.low)*(1-i.swim);
  const slow=Math.sin(i.time*2.7), gait=Math.sin(i.phase);
  const stagger=ease(i.hit)*(1-i.swim);
  // One reload from raised gun to working position, into magazine seat and
  // back to ready. The hand lags the dip to make the motion legible.
  const loading=ease(i.reload/.21)*(1-ease((i.reload-.72)/.28));
  const magazine=loading*ease((i.reload-.18)/.18)*(1-.66*ease((i.reload-.52)/.13));
  const windup=ease(i.melee/.21)*(1-ease((i.melee-.25)/.29));
  const strike=ease((i.melee-.23)/.25)*(1-ease((i.melee-.59)/.41));
  const gunAim=i.aim*(1-i.swim)*(1-strike)*(1-loading*.78)*(1-i.run*.62);
  const bob=(1-i.swim)*(i.move*Math.cos(i.phase*2)*mix(.026,.058,i.run)+slow*.012)+i.swim*slow*.06;
  return { injured, amplitude, gait, loading, magazine, windup, strike, gunAim, bob,
    drop:.22*i.low+.055*injured+.075*stagger,
    lean:.05+.20*i.run*i.move+.22*i.low+.43*i.swim+.18*strike-.24*stagger,
    sway:amplitude*gait*.15+slow*.011+stagger*.105,
    recoil:ease(i.recoil), guard:i.swim,
    leg(side:number){
      const p=i.phase+ (side<0?Math.PI:0);
      const swing=Math.sin(p), lift=Math.max(0,Math.cos(p));
      const limp=1-injured*(side>0?.49:.13);
      return {x:side*.165+amplitude*swing*i.strafe*.59,
        y:.11+lift*amplitude*mix(.46,.79,i.run)*limp+i.swim*.18,
        z:.04+swing*amplitude*i.forward*limp,
        bend:.035+lift*amplitude*.60+i.low*.11+i.swim*.14};
    },
    stroke(side:number){
      const p=i.time*5.2+(side<0?Math.PI:0);
      return {x:side*(.43+.19*Math.sin(p)),y: .91+.09*Math.sin(p+.9),z:.24+.46*Math.cos(p)};
    },
  };
}
