import {expect,test,vi} from "vitest";
import {world} from "../src/engine/state";
import {sky} from "../src/engine/skyState";
import {gameplayFogDensity} from "../src/config/weather";
const mock=vi.hoisted(()=>{
 const color={set:vi.fn(),scaleInPlace:vi.fn()};
 return {scene:{fogDensity:.01,fogColor:color,clearColor:{set:vi.fn()}},ground:{wet:false,edge:16,cold:0,snowline:9.6},height:0};
});
vi.mock("../src/engine/render",()=>({scene:mock.scene}));
vi.mock("../src/engine/region",()=>({terrain:()=>mock.ground,elevation:()=>mock.height}));
vi.mock("../src/systems/audio",()=>({thunder:vi.fn()}));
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
