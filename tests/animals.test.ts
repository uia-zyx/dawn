import {expect,test} from "vitest";
import {animalCell,planWildlife} from "../src/config/animals";
import {schema} from "../src/config/save";

test("deterministic, geographically distributed dogs and birds; infected only after outbreak",()=>{
  const all=[];
  for(let cx=-6;cx<=6;cx++)for(let cz=-6;cz<=6;cz++){
    const pre=planWildlife("dawn",cx,cz,false,()=>true),
      post=planWildlife("dawn",cx,cz,true,()=>true);
    expect(pre).toEqual(planWildlife("dawn",cx,cz,false,()=>true));
    expect(pre.every(a=>!a.infected)).toBe(true);
    expect(post.length).toBeLessThanOrEqual(4);
    expect(post.every(a=>Math.abs(a.x-(cx+.5)*animalCell)<animalCell*.65)).toBe(true);
    all.push(...post);
  }
  expect(new Set(all.map(a=>a.animalId)).size).toBe(all.length);
  for(const kind of ["dog","bird"])
    for(const sick of [true,false])expect(all.some(a=>a.kind===kind&&a.infected===sick)).toBe(true);
});

test("rejects unsuitable habitats and saves a single healthy companion compatibly",()=>{
   expect(planWildlife("dawn",1,2,true,()=>false)).toEqual([]);
   expect(schema.shape.pet.parse(undefined)).toBeUndefined();
   const pet={name:"Барс",x:17,z:24,hp:79,angle:.83,step:4,waiting:true};
   expect(schema.shape.pet.parse(pet)).toEqual(pet);
   expect(schema.shape.pet.safeParse({...pet,hp:400}).success).toBe(false);
});
