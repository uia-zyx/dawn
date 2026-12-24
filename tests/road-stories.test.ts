import { expect, test } from "vitest";
import { planExpedition } from "../src/config/expedition";
import {
  roadStories,
  roadStoryFor,
  roadStoryKey,
  roadStoryBonus,
  roadStoryOutcome,
  roadStoryStop,
} from "../src/config/roadStories";

test("each chapter has ten authored optional stable encounters outside the required post", () => {
  const journey = planExpedition("dawn", { x: 1, z: 2 });
  expect(new Set(roadStories.map((s) => s.id)).size).toBe(30);
  expect(new Set(roadStories.map((s)=>s.post)).size).toBe(30);
  for (const chapter of [0, 1, 2])
    expect(
      roadStories.filter((s) => journey[s.post].chapter === chapter),
    ).toHaveLength(10);
  for (const s of roadStories) {
    expect(roadStoryFor(s.post)).toBe(s);
    const m = journey[s.post];
    const p = roadStoryStop(m, () => true);
    expect(roadStoryStop(m, () => true)).toEqual(p);
    expect(Math.hypot(p.x - m.x, p.z - m.z)).toBeGreaterThan(8);
    expect(s.branches.some((b) => !b.cost)).toBe(true);
    if (s.echo)
      expect(
        roadStories.find((earlier) => earlier.id === s.echo)?.post,
      ).toBeLessThan(s.post);
  }
});
test("the side marker honors inaccessible points, while progress uses isolated save keys", () => {
  const m = {
    x: 1,
    z: 2,
    trail: [
      { x: 1, z: 1 },
      { x: 1, z: 2 },
    ],
  };
  const p = roadStoryStop(m, (x) => x < 0);
  expect(p.x).toBeLessThan(0);
  const keys = new Set([
    roadStoryKey("four-mugs", "lead"),
    roadStoryKey("four-mugs", "ready"),
  ]);
  const has = (id: string) => keys.has(id);
  expect(roadStoryOutcome("four-mugs", has)).toBeUndefined();
  keys.add(roadStoryKey("four-mugs", "b"));
  expect(roadStoryOutcome("four-mugs", has)).toBe(1);
  expect(roadStoryOutcome("quiet-window", has)).toBeUndefined();
});

test("all new linked cases are optional, have solvable puzzles, and unlock explicit earned bonuses",()=>{
  const journey=planExpedition("dawn",{x:1,z:2});
  const oldIds=["four-mugs","quiet-window","orange-ribbon","plate-and-paper","lamp-at-well","third-copy"];
  const expanded=roadStories.filter(s=>!oldIds.includes(s.id));
  expect(expanded).toHaveLength(24);
  for(const s of expanded){
    expect(s.echo && s.linkedBonus && s.puzzle).toBeTruthy();
    expect(s.branches.some(b=>!b.cost)).toBe(true);
    expect(journey[s.post].chapter).toBeDefined();
    const flags=new Set<string>();
    const has=(k:string)=>flags.has(k);
    expect(roadStoryBonus(s,has)).toBeUndefined();
    flags.add(roadStoryKey(s.echo!,s.linkedBonus!.when?"b":"a"));
    expect(roadStoryBonus(s,has)).toEqual(s.linkedBonus);
    expect(roadStoryOutcome(s.id,has)).toBeUndefined();
    flags.add(roadStoryKey(s.id,"b"));
    expect(roadStoryOutcome(s.id,has)).toBe(1);
    const p=s.puzzle!;
    if(p.kind==="radio"){
      expect(p.frequency).toBeGreaterThanOrEqual(824);expect(p.frequency).toBeLessThanOrEqual(1060);
      if(p.reply)expect(p.reply.options[p.reply.answer]).toBeTruthy();
    }else if(p.kind==="sequence"){
      expect(new Set(p.order).size).toBe(p.order.length);
      expect(p.order.every(i=>i>=0 && i<p.controls.length)).toBe(true);
    }else if(p.kind==="evidence"){
      expect(p.items.filter(x=>x.relevant)).toHaveLength(2);
      expect(p.items.some(x=>!x.relevant)).toBe(true);
    }else{
      const seen=new Set([p.start]), queue=[p.start];
      for(const at of queue){
        for(const n of [at-1,at+1,at-p.size,at+p.size]){
          if(n<0||n>=p.size*p.size||seen.has(n)||p.blocked.includes(n))continue;
          if(Math.abs(n-at)===1 && Math.floor(n/p.size)!==Math.floor(at/p.size))continue;
          seen.add(n);queue.push(n);
        }
      }
      expect(seen.has(p.finish),s.id).toBe(true);
    }
  }
});
