/** Recover the real browser context only at an explicit game start/resume or
 * input gesture. Do not retry every render frame or let resume rejections
 * escape: some browsers interrupt audio when a tab goes into the background. */
export function recoverAudioContext<T extends {state:string;resume:()=>Promise<void>}>(
 context:T|undefined,create:()=>T|undefined,
):T|undefined {
 try {
  if(!context||context.state==="closed")context=create();
  if(context&&context.state!=="running")void context.resume().catch(()=>{});
 }catch{/* Audio unavailable: the game must stay playable. */}
 return context;
}
