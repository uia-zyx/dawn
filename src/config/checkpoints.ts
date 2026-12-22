import {episodeBeats,episodeComplete,type Episode} from "./episode";
import {officeStops} from "./office";
import {route} from "./route";

type Progress={episode:Episode|null;choices:readonly boolean[];journey:{choices:readonly boolean[]};ending:string};
export type CheckpointMark={key:string;rank:number;title:string};

/** Only authored completion milestones advance this index. Moving, looting,
 * ordinary autosaves and office worksheet pages do not replace a checkpoint. */
export function checkpointMark(p:Progress):CheckpointMark{
  if(p.ending)return{key:"ending:"+p.ending,rank:10000,title:p.ending};
  if(p.journey.choices.length){
    const n=p.journey.choices.length;
    return{key:"expedition:"+n,rank:2000+n,title:"Обслужен пост № "+n};
  }
  if(p.choices.length){
    const n=p.choices.length;
    return{key:"prologue:"+n,rank:1000+n,title:route[n-1]?.title??"Последняя встреча"};
  }
  const e=p.episode;
  if(!e)return{key:"prologue:0",rank:1000,title:"Начало поисков"};
  if(e.step>=episodeComplete)return{key:"episode:complete",rank:900,title:"Выход из лагеря"};
  if(e.step===0){
    const n=e.office??0;
    if(n)return{key:"office:"+n,rank:10+n,title:officeStops[n-1]?.name??"Рабочая смена"};
    if(e.morning)return{key:"morning",rank:2,title:"Утренняя сводка"};
    return{key:"start",rank:1,title:"Утро перед сменой"};
  }
  return{key:"episode:"+e.step,rank:100+e.step,title:episodeBeats[e.step]?.title??"Лагерь"};
}
export function checkpointMatches(a:{seed:string;rank:number},seed:string,mark:CheckpointMark){
  return a.seed===seed&&a.rank<=mark.rank;
}
