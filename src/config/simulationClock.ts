/** Fixed gameplay clock. Rendering cadence never changes movement,
 * weather, damage or timers. An inactive/background tab does not catch up:
 * at most 12 60-Hz steps are accepted from a single frame. */
export const simulationStep = 1/60;
export const catchupSteps = 12;
export class SimulationClock {
  private remainder=0;
  reset(){this.remainder=0;}
  get interpolationAlpha(){return Math.max(0,Math.min(1,this.remainder/simulationStep));}
  advance(frameSeconds:number,step:(dt:number)=>boolean|void){
    const elapsed=Number.isFinite(frameSeconds)?Math.max(0,frameSeconds):0;
    this.remainder=Math.min(simulationStep*catchupSteps,this.remainder+elapsed);
    let count=0;
    while(count<catchupSteps&&this.remainder>=simulationStep-1e-10){
      this.remainder=Math.max(0,this.remainder-simulationStep);
      count++;
      if(step(simulationStep)===false){this.reset();break;}
    }
    return count*simulationStep;
  }
}
