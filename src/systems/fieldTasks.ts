import { create } from "zustand";
import type { FieldPuzzle, RadioPuzzle } from "../config/fieldChallenges";
import { world } from "../engine/state";
import { useUI } from "../ui/store";
import { keys,cancelTouchControls } from "./input";
type Request = {
  id: number;
  puzzle: FieldPuzzle;
  success: () => void;
  cancel: () => void;
  skip?: () => void;
};
export const useFieldTask = create<{ task: Request | null }>(() => ({
  task: null,
}));
let serial = 0;
export function openFieldTask(
  puzzle: FieldPuzzle,
  success: () => void,
  cancel: () => void,
  skip?: () => void,
) {
  cancelTouchControls();
  world.state = "reading";
  world.mouseDown = world.queuedShot = false;
  for (const name in keys) keys[name] = false;
  useUI.setState({ modal: null });
  useFieldTask.setState({
    task: { id: ++serial, puzzle, success, cancel, skip },
  });
}
export function openFieldRadio(
  options: Omit<RadioPuzzle, "kind">,
  success: () => void,
  cancel: () => void,
  skip?: () => void,
) {
  openFieldTask({ ...options, kind: "radio" }, success, cancel, skip);
}
export function closeFieldTask(
  id: number,
  outcome: "success" | "cancel" | "skip",
) {
  const task = useFieldTask.getState().task;
  if (task?.id !== id || (outcome === "skip" && !task.skip)) return;
  useFieldTask.setState({ task: null });
  task[outcome]?.();
}
