import { readingDuration } from "./polish";
import {qualityProfiles} from "./qualityProfiles";
export const subtitleDuration = (line:string)=>readingDuration(line,qualityProfiles.reading);

/** Pacing for authored shots. Speech can finish before the cut and visual
 * beats always have time to resolve. Long dialogue gets a longer take,
 * rather than disappearing at the old thirteen-second ceiling. */
export function cinematicDuration(set:string,line:string){
  const words=line.trim().split(/\s+/).length;
  const spoken=2.2+Math.max(words/2.5,Array.from(line.trim()).length/14);
  const action=set==="crash"?11:set==="ward"?15:set==="receiver"?10:
    set==="ferry"||set==="station"||set==="train"?9:6;
  return Math.max(action,spoken+(set==="ward"?2.2:1.0));
}
