import { create } from "zustand";
import type { FieldPuzzle, RadioPuzzle } from "../config/fieldChallenges";
import { world } from "../engine/state";
import { useUI } from "../ui/store";
import { keys } from "./input";
type Request = {
  id: number;
  puzzle: FieldPuzzle;
  success: () => void;
  cancel: () => void;
};
export const useFieldTask = create<{ task: Request | null }>(() => ({
  task: null,
}));
let serial = 0;
export function openFieldTask(
  puzzle: FieldPuzzle,
  success: () => void,
  cancel: () => void,
) {
  world.state = "reading";
  world.mouseDown = world.queuedShot = false;
  for (const name in keys) keys[name] = false;
  useUI.setState({ modal: null });
  useFieldTask.setState({ task: { id: ++serial, puzzle, success, cancel } });
}
export function openFieldRadio(
  options: Omit<RadioPuzzle, "kind">,
  success: () => void,
  cancel: () => void,
) {
  openFieldTask({ ...options, kind: "radio" }, success, cancel);
}
export function closeFieldTask(id: number, success: boolean) {
  const task = useFieldTask.getState().task;
  if (task?.id !== id) return;
  useFieldTask.setState({ task: null });
  (success ? task.success : task.cancel)();
}
