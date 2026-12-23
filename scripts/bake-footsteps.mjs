// Original generated waveform bank, no external recordings.
// Run with Node 24+: node scripts/bake-footsteps.mjs
import {writeFileSync,mkdirSync} from "node:fs";
import {renderFootstep,footVariantCount} from "../src/config/footstepSound.ts";
const materials=["pavement","floor","grass","earth","gravel","mud","snow","water"];
const dir=new URL("../src/config/footstepBank/",import.meta.url);
mkdirSync(dir,{recursive:true});
for(const surface of materials){
 const variants=Array.from({length:footVariantCount},(_,i)=>{
 const samples=renderFootstep(surface,i),pcm=Buffer.alloc(samples.length*2);
 for(let j=0;j<samples.length;j++)pcm.writeInt16LE(Math.round(samples[j]*32767),j*2);
 return pcm.toString("base64");
 });
 writeFileSync(new URL(surface+".ts",dir),"// Generated original procedural PCM. Regenerate: node scripts/bake-footsteps.mjs\nexport default "+JSON.stringify(variants,null,2)+";\n");
}
