import { peaceful, type Episode } from "./episode";
export const storyPetName="Барс";
// The companion is an episode event, not a second quest gate. Older
// campaign saves after the escape can discover him in an optional encounter.
export function canRescuePet(episode:Episode|null,survival:boolean,hasPet:boolean) {
  return !survival&&!hasPet&&!peaceful(episode)&&(episode===null||episode.step>=5);
}
export function leavingCamp(stage:number,survival:boolean) {
  return stage===4&&!survival;
}
