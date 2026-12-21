import { create } from "zustand";
import { world } from "../engine/state";
import { keys } from "../systems/input";
export type Action = [string, () => void];
interface Modal {
  title: string;
  body: string;
  buttons: Action[];
  form?: boolean | "keys";
}
interface UI {
  film?: { heading: string; subtitle: string; index: number; total: number; paused: boolean };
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
) {
  world.mouseDown = false;
  for (const k in keys) keys[k] = false;
  useUI.setState({ modal: { title, body, buttons, form } });
}
