import {expect,test} from 'vitest';
import {generate,roads,terrain,atBuilding,cell,excavated} from '../src/engine/region';
import {waterDepth,swimming,footContactSurface,legacyBridgeStyle} from '../src/engine/river';
import {habitat} from '../src/engine/biomes';
import {selectFootSurface,strideDistance} from '../src/config/audioDesign';
import {vegetationCover} from '../src/engine/surfacePalette';
import {footEffect} from '../src/config/effectDesign';
import {bakedFootstep} from '../src/config/footstepBank';
test('actual generated dry bridges use solid existing footsteps and no splash particles',()=>{
 generate('dawn');let total=0,wood=0,solid=0,wet=0;const banks=new Set<string>();
 for(const p of roads){if(Math.max(Math.abs(p.x),Math.abs(p.z))>1300)continue;const t=terrain(p.x,p.z);if(t.edge>=-.3||t.road>1.2||waterDepth(p)!==0||swimming(p)||atBuilding(p,-.4))continue;
  total++;const k=habitat(t),contact=footContactSurface(p,t),place=t.surface&&t.surface!=='park'?'city':k;
  expect(contact.water).toBe(false);expect(strideDistance(false,false,contact.water)).toBe(1.53);
  expect(selectFootSurface({...t,cover:vegetationCover(t,k)},place,false,0)).toBe('water');
  const deck=selectFootSurface({...t,cover:vegetationCover(t,k),...contact},place,false,0);
  const expected=!t.surface&&legacyBridgeStyle(p.x,p.z)===0?'floor':'pavement';expect(deck).toBe(expected);
  expect(footEffect(deck,0,false)?.kind).not.toBe('splash');if(deck==='floor')wood++;else solid++;banks.add(deck);
  // The actual excavation rule reopens water, instead of treating every
  // road under negative shore as a bridge regardless of mutable state.
  if(!wet){const id=cell(p.x,p.z);excavated.set(id,1);try{const submerged=footContactSurface(p,t);expect(waterDepth(p)).toBeGreaterThan(0);expect(swimming(p)).toBe(true);expect(submerged.water).toBe(true);expect(submerged.bridge).toBeUndefined();expect(selectFootSurface({...t,...submerged},place,false,0)).toBe('water');expect(footEffect('water',0,false)?.kind).toBe('splash');wet++;}finally{excavated.delete(id);}}
 }
 expect(total).toBe(3567);expect(wood).toBeGreaterThan(0);expect(solid).toBeGreaterThan(0);expect(wet).toBe(1);
 for(const deck of banks){const old=bakedFootstep('water',0),next=bakedFootstep(deck as 'floor'|'pavement',0);expect(next.length).toBeLessThan(old.length);expect(next.length).toBeGreaterThan(3000);}
},120000);
test('ordinary generated shore, mud, roads and swimming keep their existing surface mapping',()=>{
 generate('dawn');let dry=0,wet=0;
 for(let x=-600;x<=600;x+=13)for(let z=-600;z<=600;z+=13){const p={x,z},g=terrain(x,z);if(g.edge<0&&waterDepth(p)===0)continue;const kind=habitat(g),place=g.surface&&g.surface!=='park'?'city':kind,covered=vegetationCover(g,kind),contact=footContactSurface(p,g);expect(contact.bridge).toBeUndefined();const old=selectFootSurface({...g,cover:covered},place,false,0),next=selectFootSurface({...g,cover:covered,...contact},place,false,0);expect(next).toBe(old);if(contact.water)wet++;else dry++;}
 expect(dry).toBeGreaterThan(500);expect(wet).toBeGreaterThan(100);
},120000);
