import { describe,expect,it } from "vitest";
import { approachPose,humanPose,poseState } from "../src/engine/humanPose";
const idle={time:1,phase:0,move:0,run:0,low:0,swim:0,strafe:0,forward:1,
  aim:0,reload:0,melee:0,hit:0,recoil:0,health:100};
describe("visual character animation",()=>{
  it("uses opposing planted and lifted feet; sprint, strafe and reverse have distinct stride",()=>{
    const walk=humanPose({...idle,move:1,phase:.8});
    const run=humanPose({...idle,move:1,run:1,phase:.8});
    expect(walk.leg(1).z).toBeGreaterThan(walk.leg(-1).z);
    expect(walk.leg(1).y).toBeGreaterThan(walk.leg(-1).y);
    expect(run.leg(1).z).toBeGreaterThan(walk.leg(1).z);
    expect(humanPose({...idle,move:1,phase:.8,forward:-1}).leg(1).z).toBeLessThan(.04);
    expect(humanPose({...idle,move:1,phase:.8,strafe:1,forward:0}).leg(1).x).toBeGreaterThan(.165);
  });
  it("blends ready, crouch, magazine work, strike recovery, hurt and swim independently",()=>{
    const still=humanPose(idle), aimed=humanPose({...idle,aim:1});
    expect(aimed.gunAim).toBeGreaterThan(still.gunAim);
    expect(humanPose({...idle,low:1}).drop).toBeGreaterThan(still.drop);
    expect(humanPose({...idle,health:20,hit:.8}).sway).toBeGreaterThan(still.sway);
    expect(humanPose({...idle,aim:1,reload:.48}).magazine).toBeGreaterThan(.8);
    expect(humanPose({...idle,aim:1,reload:1}).gunAim).toBe(aimed.gunAim);
    expect(humanPose({...idle,melee:.19}).windup).toBeGreaterThan(.9);
    expect(humanPose({...idle,melee:.52}).strike).toBe(1);
    expect(humanPose({...idle,melee:1}).strike).toBe(0);
    const swim=humanPose({...idle,aim:1,swim:1,move:1});
    expect(swim.gunAim).toBe(0);
    expect(swim.stroke(1).z).not.toBe(swim.stroke(-1).z);
  });
  it("uses frame-rate-independent easing and doesn't serialize animation timers",()=>{
    expect(approachPose(approachPose(0,1,.04,9),1,.06,9)).toBeCloseTo(approachPose(0,1,.10,9));
    const anEntity={hp:40};
    expect(poseState(anEntity)).toBe(poseState(anEntity));
    poseState(anEntity).hurtAt=1;
    expect(JSON.stringify(anEntity)).toBe('{"hp":40}');
    expect(poseState({hp:40}).hurtAt).toBeUndefined();
  });
});
