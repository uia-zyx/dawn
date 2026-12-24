import {expect,test,vi} from "vitest";
import {world} from "../src/engine/state";
import {sky} from "../src/engine/skyState";
import {weatherFogScale} from "../src/config/weatherState";
import {gameplayFogDensity} from "../src/config/weather";
const mock=vi.hoisted(()=>{
 const color={set:vi.fn(),scaleInPlace:vi.fn()};
 return {scene:{fogDensity:.01,fogColor:color,clearColor:{set:vi.fn()}},ground:{wet:false,edge:16,cold:0,snowline:9.6},height:0};
});
vi.mock("../src/engine/render",()=>({scene:mock.scene,dynamic:{box:vi.fn()}}));
vi.mock("../src/engine/region",()=>({terrain:()=>mock.ground,elevation:()=>mock.height}));
vi.mock("../src/systems/audio",()=>({thunder:vi.fn(),sound:vi.fn()}));
vi.mock("../src/systems/hud",()=>({notify:vi.fn()}));
import {initializeWeatherView,changeWeather,updateWeather} from "../src/systems/weather";

test("actual weather initialization isolates scene state, preserves saved saturation and weather clock",()=>{
 world.dayTime=13.1;world.weatherTime=161;world.front=4;world.groundWetness=.73;world.air=-30;world.lightning=1;
 Object.assign(sky,{light:.3,storm:0,rain:0,snow:1,cold:1,wetness:1,rgb:[0,0,0]});
 initializeWeatherView();
 expect(sky).toMatchObject({light:.56,storm:1,rain:1,snow:0,cold:0,wetness:.73});
 expect(world.weatherIndex).toBe(4);expect(world.air).toBe(15);
 expect(world.lightning).toBe(0);
 expect(world.groundWetness).toBe(.73);expect(world.weatherTime).toBe(161);expect(world.front).toBe(4);
 expect(mock.scene.fogDensity).toBe(gameplayFogDensity(4,4));
 // A different session in the same page must not inherit the previous storm.
 world.front=0;world.groundWetness=0;world.weatherTime=321;
 initializeWeatherView();
 expect(sky).toMatchObject({light:1,storm:0,rain:0,snow:0,cold:0,wetness:0});
 expect(world.weatherIndex).toBe(0);expect(world.weatherTime).toBe(321);
 // During ordinary play, however, changing weather still blends continuously.
 changeWeather(4);
 expect(world.weatherIndex).toBe(4);expect(sky.storm).toBe(0);expect(sky.light).toBe(1);
 updateWeather(1/30);
 expect(sky.storm).toBeGreaterThan(0);expect(sky.storm).toBeLessThan(.01);
 expect(sky.light).toBeGreaterThan(.99);expect(sky.light).toBeLessThan(1);
 expect(world.groundWetness).toBe(0);
});
test("restoring mountain snowfall and local mist uses terrain and front, not previous active index",()=>{
 world.front=2;world.dayTime=6;world.groundWetness=.37;mock.height=12;mock.ground.cold=1;
 initializeWeatherView();
 expect(world.weatherIndex).toBe(2);expect(world.air).toBeLessThan(0);
 expect(sky).toMatchObject({light:.88,storm:0,rain:0,snow:1,cold:1,wetness:.37});
 mock.height=0;mock.ground.cold=0;mock.ground.wet=true;mock.ground.edge=3;
 initializeWeatherView();
 expect(world.front).toBe(2);expect(world.weatherIndex).toBe(1);
 expect(sky).toMatchObject({light:.72,storm:0,rain:1,snow:0,cold:0,wetness:.37});
 world.front=0;initializeWeatherView();
 expect(world.front).toBe(0);expect(world.weatherIndex).toBe(3);
 expect(sky).toMatchObject({light:.8,storm:0,rain:0,snow:0,cold:0,wetness:.37});
 expect(mock.scene.fogDensity).toBe(gameplayFogDensity(0,3));
 mock.ground.wet=false;mock.ground.edge=16;
 initializeWeatherView();
 expect(world.front).toBe(0);expect(world.weatherIndex).toBe(0);
 expect(sky.light).toBe(1);
});

import {updateZone} from "../src/systems/anomalies";
import {zones} from "../src/config/anomalies";
test("restored fog base matches a zero-time actual weather step, with no dawn/night flash",()=>{
 const base=sky.fogRGB;
 for(const front of [0,1,2,3,4])for(const hour of [0,3,6.75,12,18.45,23])for(const wet of [false,true]){
  world.front=front;world.dayTime=hour;world.weatherTime=900;mock.height=0;mock.ground.wet=wet;mock.ground.edge=wet?3:16;mock.ground.cold=0;
  initializeWeatherView();const before=[...sky.fogRGB];
  const oldScale=.12+Math.max(.08,Math.min(1,Math.sin(((hour-6)/24)*Math.PI*2)*1.4))*.88;
  expect(weatherFogScale(hour,0)).toBe(oldScale);expect(before).toEqual(sky.rgb.map(x=>x*oldScale));
  expect(mock.scene.fogColor.set).toHaveBeenLastCalledWith(...before);
  updateWeather(0);expect(sky.fogRGB).toEqual(before);expect(sky.fogRGB).toBe(base);
  expect(mock.scene.fogColor.set).toHaveBeenLastCalledWith(...before);
 }
});
test("actual red-zone fog override remains the render base and clears on weather step",()=>{
 world.front=0;world.dayTime=6.75;world.weatherTime=900;world.zone=-1;world.zombies=[];
 world.player.x=zones[5].x;world.player.z=zones[5].z;initializeWeatherView();const normal=[...sky.fogRGB];
 updateZone();expect(world.zone).toBe(5);expect(sky.fogRGB).toEqual([1,.17,.1]);
 expect(mock.scene.fogColor.set).toHaveBeenLastCalledWith(1,.17,.1);expect(mock.scene.fogDensity).toBe(.02);
 world.player.x+=100;updateWeather(0);updateZone();expect(world.zone).toBe(-1);expect(sky.fogRGB).toEqual(normal);
});
