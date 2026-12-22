import type {GrassMark} from "../engine/grassMarks";

export const recoverySpan={flat:80,ash:540} as const;
export type RecoveryMark=[cell:string,kind:GrassMark,due:number];
/** Single climate-adjusted game clock; no wall-clock simulation. */
export function growVegetationClock(now:number,dt:number,front:number,warmth:number) {
  const scale=front===2?.35:front===1||front===4?1.35:1;
  return now+Math.max(0,dt)*scale*(warmth<0?.55:1);
}
/** Priority queue: expired marks are checked in order, not by walking the map. */
export class RecoveryQueue {
  private nodes:RecoveryMark[]=[];
  private ledger=new Map<string,RecoveryMark>();
  clear(){this.nodes=[];this.ledger.clear();}
  records(){return [...this.ledger.values()];}
  has(cell:string){return this.ledger.has(cell);}
  put(cell:string,kind:GrassMark,due:number){
    const row:RecoveryMark=[cell,kind,due];
    this.ledger.set(cell,row);
    const h=this.nodes;let i=h.length;h.push(row);
    while(i>0){
      const p=Math.floor((i-1)/2);
      if(h[p][2]<=due)break;
      h[i]=h[p];i=p;
    }
    h[i]=row;
  }
  expire(now:number,budget:number,onDue:(cell:string,kind:GrassMark)=>void){
    const h=this.nodes;
    while(budget-->0&&h.length&&h[0][2]<=now){
      const row=h[0],last=h.pop()!;
      if(h.length){
        let i=0;
        while(i*2+1<h.length){
          let child=i*2+1;
          if(child+1<h.length&&h[child+1][2]<h[child][2])child++;
          if(h[child][2]>=last[2])break;
          h[i]=h[child];i=child;
        }
        h[i]=last;
      }
      if(this.ledger.get(row[0])===row){
        this.ledger.delete(row[0]);onDue(row[0],row[1]);
      }
    }
  }
}
