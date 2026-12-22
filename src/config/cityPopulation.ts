import {episodeActive,peaceful,type Episode} from "./episode";

// Scripted camp routines remain authoritative; streamed urban survivors
// populate the city after the campaign releases the player into the world.
export const peaceBeforeCityRuin=(e:Episode|null)=>peaceful(e)||episodeActive(e);
