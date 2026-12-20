import { useState } from "react";
import { actions, bindings, remap } from "../config/controls";
export function Bindings() {
  const [active, select] = useState("");
  return (
    <div className="bindings">
      {Object.entries(actions).map(([id, label]) => (
        <button
          key={id}
          onClick={() => select(id)}
          onKeyDown={(e) => {
            if (active === id && e.code !== "Escape") {
              e.preventDefault();
              e.stopPropagation();
              if (remap(id, e.code)) select("");
            }
          }}
        >
          {label}
          <kbd>{active === id ? "…" : bindings[id].replace("Key", "")}</kbd>
        </button>
      ))}
    </div>
  );
}
