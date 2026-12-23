/** One readiness probe per frame; never hold the start screen forever if a
 * driver refuses a shader. Native visible-frame recovery remains authoritative. */
export type WarmupJob={name:string;ready:()=>boolean;dispose?:()=>void};
export type WarmupStats={mode:string;total:number;completed:number;failed:number;done:boolean;elapsedMs:number;failedNames:string[]};
export class ShaderWarmupBudget{
 private cursor=0;
 private started:number|undefined;
 private taskStart:number|undefined;
 private complete=0;
 private failures:string[]=[];
 constructor(readonly mode:string,private readonly jobs:readonly WarmupJob[],private readonly deadlineMs=12000,private readonly jobMs=3000){}
 step(now:number):WarmupStats{
   this.started??=now;this.taskStart??=now;
   if(this.cursor<this.jobs.length){
     if(now-this.started>=this.deadlineMs){
       while(this.cursor<this.jobs.length)this.finish(false);
     }else{
       try{
         if(this.jobs[this.cursor].ready())this.finish(true,now);
         else if(now-this.taskStart>=this.jobMs)this.finish(false,now);
       }catch{this.finish(false,now);}
     }
   }
   return {mode:this.mode,total:this.jobs.length,completed:this.complete,failed:this.failures.length,
     done:this.cursor===this.jobs.length,elapsedMs:Math.round(now-this.started),failedNames:[...this.failures]};
 }
 private finish(ok:boolean,now?:number){
   const job=this.jobs[this.cursor++];
   if(ok)this.complete++;else this.failures.push(job.name);
   try{job.dispose?.();}catch{}
   this.taskStart=now;
 }
 cancel(){while(this.cursor<this.jobs.length)this.finish(false);}
}
