import {ItemIcon} from "./ItemIcon";
import {X} from "lucide-react";
import { Bindings } from "./Bindings";
import { balance } from "../config/balance";
import * as Dialog from "@radix-ui/react-dialog";
import { world } from "../engine/state";
import { resumeGame } from "../systems/session";
import { useUI } from "./store";
import { weatherTypes } from "../config/weather";
export function Modal() {
  const modal = useUI((s) => s.modal);
  if (!modal) return null;
  function close() {
    if (world.state === "dead") return;
    useUI.setState({ modal: null });
    if (world.state === "reading") resumeGame();
  }
  const actions = (
    <div id="actions">
            {modal.buttons.map(([label, action, icon]) => (
              <button
                key={label}
                onClick={() => {
                  useUI.setState({ modal: null });
                  action();
                }}
              >
                {icon&&<ItemIcon id={icon}/>}
                <span>{label}</span>
              </button>
            ))}
          </div>
  );
  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            close();
          }}
          className={modal.variant?"dialog "+modal.variant+"-dialog":modal.desktop?"dialog office-dialog":"dialog"}
          id="modal"
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          {world.state!=="dead"&&<button type="button" className={modal.variant==="inventory"||modal.variant==="loot"?"bag-close dialog-close":"dialog-close"} aria-label="Закрыть окно" onClick={close}><X size={19} aria-hidden="true"/></button>}
          <Dialog.Title>{modal.title}</Dialog.Title>
          <Dialog.Description>{modal.body}</Dialog.Description>
          {modal.form === "keys" ? (
            <Bindings />
          ) : (
            modal.form && (
              <div className="fields">
                <label>
                  Код мира{" "}
                  <input
                    maxLength={40}
                    defaultValue={world.seed}
                    onChange={(e) => (world.seed = e.target.value || "dawn")}
                  />
                </label>
                <label>
                  Сложность{" "}
                  <select
                    defaultValue="normal"
                    onChange={(e) =>
                      (world.difficulty =
                        balance.difficulty[
                          e.target.value as keyof typeof balance.difficulty
                        ])
                    }
                  >
                    <option value="easy">Легко</option>
                    <option value="normal">Обычно</option>
                    <option value="hard">Тяжело</option>
                  </select>
                </label>
                <label>
                  Погода{" "}
                  <select
                    onChange={(e) =>
                      (world.weatherIndex = Number(e.target.value))
                    }
                  >
                    {weatherTypes.map((v, i) => (
                      <option key={v.name} value={i}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )
          )}
          {modal.variant==="loot"&&<div className="loot-illustration"><ItemIcon id="crate"/><span>Осмотрите содержимое. Забирайте только нужные припасы или весь доступный запас.</span></div>}
          {modal.variant==="inventory"&&<>{modal.buttons.length>1&&<h3 className="bag-action-title">Быстрые действия</h3>}{actions}</>}
          {modal.desktop}
          {modal.variant!=="inventory"&&actions}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
