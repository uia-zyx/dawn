import {dynamic} from "./render";
import {elevation} from "./region";
export function drawShortwave(x:number,z:number,base=.6,live=false){
  const y=elevation(x,z)+base;
  dynamic.box(x,y-.07,z,.67,.13,.43,0x3c3a30);
  dynamic.box(x,y+.10,z,.62,.22,.38,0x545851);
  dynamic.box(x,y+.10,z+.198,.54,.16,.03,0x252928);
  dynamic.box(x-.133,y+.125,z+.224,.218,.071,.019,live?0x79a88d:0x5c7067);
  for(let i=0;i<4;i++)dynamic.box(x+.103+i*.039,y+.102,z+.224,.015,.079,.014,0x918b73);
  for(const a of [-.24,.21])dynamic.box(x+a,y+.145,z-.126,.075,.056,.075,0x303030);
  dynamic.box(x-.254,y+.47,z-.10,.021,.63,.023,0xa4a69e);
  dynamic.box(x-.254,y+.797,z-.10,.039,.037,.039,0x676758);
  dynamic.box(x+.027,y-.032,z+.21,.054,.03,.028,0x97795d);
}
