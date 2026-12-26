import type {ItemId} from "../config/inventoryItems";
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
  variant?: "inventory"|"loot"|"journal";
}
interface UI {
  film?: { heading: string; subtitle: string; index: number; total: number; paused: boolean; remaining?:number };
  atlas?: boolean;
  menu: boolean;
  paused: boolean;
  modal: Modal | null;
  message: string;
  tick: number;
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
