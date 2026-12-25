import {mergePickups,type ItemId,type PickupItem} from "../config/inventoryItems";
import type { ReactNode } from "react";
import { create } from "zustand";
import { world } from "../engine/state";
import { keys,cancelTouchControls } from "../systems/input";
export type Action = [string, () => void, ItemId?];
interface Modal {
  title: string;
  body: string;
  buttons: Action[];
  form?: boolean | "keys";
  desktop?:ReactNode;
  variant?: "inventory"|"loot";
}
interface UI {
  film?: { heading: string; subtitle: string; index: number; total: number; paused: boolean; remaining?:number };
  atlas?: boolean;
  menu: boolean;
  paused: boolean;
  modal: Modal | null;
  message: string;
  tick: number;
  pickup?:{items:PickupItem[];serial:number};
}
export const useUI = create<UI>(() => ({
  menu: true,
  paused: false,
  message: "",
  modal: null,
  tick: 0,
}));
export function show(
  title: string,
  body: string,
  buttons: Action[],
  form: boolean | "keys" = false,
  desktop?:ReactNode,
  variant?:Modal["variant"],
) {
  cancelTouchControls();
  world.mouseDown = world.queuedShot = false;
  for (const k in keys) keys[k] = false;
  useUI.setState({ modal: { title, body, buttons, form, desktop, variant } });
}

let pickupSerial=0;
export function announcePickup(items:readonly PickupItem[]){
  const added=mergePickups(items);
  if(!added.length)return;
  const prior=useUI.getState().pickup;
  // Merge nearby sequential acquisitions (individual crate clicks, stacked drops).
  const combined=mergePickups([...(prior?.items??[]),...added]).slice(-8);
  useUI.setState({pickup:{items:combined,serial:++pickupSerial}});
}
