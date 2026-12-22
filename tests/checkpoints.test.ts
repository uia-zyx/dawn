import {describe,it,expect} from "vitest";
import {checkpointMark,checkpointMatches} from "../src/config/checkpoints";
import {officeStops} from "../src/config/office";
import {episodeComplete} from "../src/config/episode";

const make=(episode:Parameters<typeof checkpointMark>[0]["episode"],choices:boolean[]=[],posts:boolean[]=[],ending="")=>({episode,choices,journey:{choices:posts},ending});
describe("campaign checkpoints",()=>{
  it("only advances on meaningful story milestones, never worksheet pages",()=>{
    expect(checkpointMark(make({step:0,morning:true,office:1,sheet:0}))).toEqual(checkpointMark(make({step:0,morning:true,office:1,sheet:6})));
    const checkpoints=[make({step:0}),make({step:0,morning:true}),...officeStops.map((_,i)=>make({step:0,morning:true,office:i+1})),
      ...Array.from({length:episodeComplete},(_,i)=>make({step:i+1})),make({step:episodeComplete},[true]),make({step:episodeComplete},[true,true]),
      make({step:episodeComplete},[true,true],[false]),make({step:episodeComplete},[true,true],[false,true]),make(null,[true],[true],"Новый рассвет")].map(checkpointMark);
    expect(new Set(checkpoints.map(c=>c.key)).size).toBe(checkpoints.length);
    checkpoints.slice(1).forEach((c,i)=>expect(c.rank).toBeGreaterThan(checkpoints[i].rank));
  });
  it("legacy campaign has a stable baseline and seed/future guards",()=>{
    const now=checkpointMark(make(null,[true]));
    expect(checkpointMark(make(null))).toMatchObject({key:"prologue:0",rank:1000});
    expect(checkpointMatches({seed:"old",rank:999},"new",now)).toBe(false);
    expect(checkpointMatches({seed:"new",rank:now.rank+1},"new",now)).toBe(false);
    expect(checkpointMatches({seed:"new",rank:now.rank-1},"new",now)).toBe(true);
  });
});
