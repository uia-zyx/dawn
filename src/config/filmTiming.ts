import { readingDuration } from "./polish";
import {qualityProfiles} from "./qualityProfiles";
export const subtitleDuration = (line:string)=>readingDuration(line,qualityProfiles.reading);
