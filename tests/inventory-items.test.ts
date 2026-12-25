import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,test} from "vitest";
import {gainedItems,mergePickups,inventoryItems,itemAmount,type ItemId} from "../src/config/inventoryItems";
import {packPieces,lootPieces} from "../src/config/inventoryModels";
import {ItemIcon} from "../src/ui/ItemIcon";

test("pickup records represent actual positive resource differences and merge repeated acquisitions",()=>{
  expect(gainedItems({water:2,med:1,pistolAmmo:Infinity,fuelStock:1},{water:3,med:0,pistolAmmo:Infinity,fuelStock:4.5}))
    .toEqual([{id:"water",count:1},{id:"fuelStock",count:3.5,unit:"л"}]);
  expect(mergePickups([{id:"wood",count:1},{id:"wood",count:2},{id:"med",count:0},{id:"parts",count:-1}]))
    .toEqual([{id:"wood",count:3}]);
  expect(itemAmount(Infinity)).toBe("∞");
  expect(itemAmount(1.234)).toBe("1.2");
});
test("all equipped and collectable items have authored SVG artwork and descriptions",()=>{
  const keys=Object.keys(inventoryItems) as ItemId[];
  const output=keys.map(id=>renderToStaticMarkup(createElement(ItemIcon,{id})));
  expect(output.every(s=>s.includes("<svg")&&s.includes("viewBox"))).toBe(true);
  expect(new Set(output).size).toBeGreaterThan(keys.length-5);
  for(const id of keys)expect(inventoryItems[id].hint.length).toBeGreaterThan(3);
});
test("detailed backpack and distinct pooled drop meshes use bounded geometry",()=>{
  expect(packPieces(true).length).toBeGreaterThan(packPieces(false).length);
  expect(packPieces(true).length).toBeLessThan(32);
  expect(lootPieces("med")).not.toEqual(lootPieces("parts"));
  expect(lootPieces("parts")).not.toEqual(lootPieces("ammo"));
  for(const pieces of [packPieces(true),lootPieces("med"),lootPieces("parts"),lootPieces("ammo")]){
    for(const piece of pieces){
      expect(piece.every(Number.isFinite)).toBe(true);
      expect(piece.slice(3,6).every(n=>n>0)).toBe(true);
    }
  }
});

import {announcePickup,clearPickup,getPickup,subscribePickup} from "../src/systems/lootFeedback";
test("pickup event stream works without React, DOM or a game scene",()=>{
  clearPickup();
  let notifications=0;
  const unsubscribe=subscribePickup(()=>notifications++);
  announcePickup([{id:"med",count:1}]);
  const first=getPickup()!;
  announcePickup([{id:"med",count:1},{id:"wood",count:2}]);
  clearPickup(first.serial);
  expect(getPickup()?.items).toEqual([{id:"med",count:2},{id:"wood",count:2}]);
  expect(notifications).toBe(2);
  unsubscribe();clearPickup();
  expect(notifications).toBe(2);
});
