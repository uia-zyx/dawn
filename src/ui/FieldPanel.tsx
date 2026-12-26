import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { X } from "lucide-react";
import {
  frequencyText,
  hashField,
  reachStep,
  signalStrength,
  tuningMax,
  tuningMin,
  type CrossingPuzzle,
  type EvidencePuzzle,
  type FieldPuzzle,
  type RadioPuzzle,
  type SequencePuzzle,
} from "../config/fieldChallenges";
import { closeFieldTask, useFieldTask } from "../systems/fieldTasks";
import "./field.css";

type Pass = { pass: () => void };
function Receiver({ puzzle, pass }: { puzzle: RadioPuzzle } & Pass) {
  const [value, setValue] = useState(830 + (hashField(puzzle.title) % 16));
  const [locked, lock] = useState(false);
  const [feedback, message] = useState("");
  const strength = signalStrength(value, puzzle.frequency);
  const seek = (next: number) => {
    setValue(Math.max(tuningMin, Math.min(tuningMax, next)));
    message("");
  };
  return (
    <div className="receiver">
      <div className="field-channel">
        <small aria-hidden="true">ПРИЁМНИК · УКВ</small>
        <output>{frequencyText(value)}</output>
        <span>МГц</span>
        <meter min={0} max={100} value={strength} aria-label="Сила сигнала" />
        <small>
          {strength >= 99
            ? "Голос без помех"
            : strength > 30
              ? "Слышны обрывки слов"
              : "Только шум"}
        </small>
      </div>
      {!locked ? (
        <>
          <label>
            Частота
            <input
              aria-label="Частота"
              type="range"
              min={tuningMin}
              max={tuningMax}
              step={1}
              value={value}
              onChange={(e) => seek(Number(e.target.value))}
            />
          </label>
          <div className="receiver-scale" aria-hidden="true">
            <span>82,4</span><span>88</span><span>94</span><span>100</span><span>106</span>
          </div>
          <div className="field-actions">
            {[
              [-10, "−1 МГц"],
              [-1, "−0,1 МГц"],
              [1, "+0,1 МГц"],
              [10, "+1 МГц"],
            ].map(([step, label]) => (
              <button key={step} onClick={() => seek(value + Number(step))}>
                {label}
              </button>
            ))}
            <button
              className="field-primary"
              onClick={() => {
                if (value !== puzzle.frequency) {
                  message(
                    "Это не рабочий канал. Сверьте частоту с карточкой: пики помех тоже дают сигнал.",
                  );
                  return;
                }
                if (puzzle.reply) {
                  lock(true);
                  message("Канал настроен. Дежурный ждёт условный сигнал.");
                } else pass();
              }}
            >
              Поймать сигнал
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{puzzle.reply!.prompt}</p>
          <div className="field-actions">
            {puzzle.reply!.options.map((a, i) => (
              <button
                key={a}
                onClick={() =>
                  i === puzzle.reply!.answer
                    ? pass()
                    : message("Дежурный не подтверждает этот сигнал.")
                }
              >
                {a}
              </button>
            ))}
          </div>
        </>
      )}
      <div role="status">{feedback}</div>
    </div>
  );
}
function Evidence({ puzzle, pass }: { puzzle: EvidencePuzzle } & Pass) {
  const [open, inspect] = useState<number[]>([]);
  const [selection, select] = useState<number[]>([]);
  const [feedback, message] = useState("");
  return (
    <div>
      <div className="field-evidence">
        {puzzle.items.map((item, i) => (
          <section key={item.name} data-selected={selection.includes(i)}>
            <button
              onClick={() => inspect((a) => (a.includes(i) ? a : [...a, i]))}
            >
              {open.includes(i) ? item.name : "Осмотреть: " + item.name}
            </button>
            {open.includes(i) && (
              <>
                <p>{item.detail}</p>
                <label>
                  <input
                    type="checkbox"
                    checked={selection.includes(i)}
                    onChange={() =>
                      select((a) =>
                        a.includes(i) ? a.filter((n) => n !== i) : [...a, i],
                      )
                    }
                  />{" "}
                  Отобрать
                </label>
              </>
            )}
          </section>
        ))}
      </div>
      <button
        className="field-primary"
        onClick={() => {
          if (
            !puzzle.items.every(
              (item, i) => item.relevant === selection.includes(i),
            )
          )
            message(
              "Нужны все подходящие свидетельства без лишних. Откройте карточки и сравните их с подсказкой.",
            );
          else pass();
        }}
      >
        Сверить находки
      </button>
      <div role="status">{feedback}</div>
    </div>
  );
}
function Mechanism({ puzzle, pass }: { puzzle: SequencePuzzle } & Pass) {
  const [done, step] = useState<number[]>([]);
  const [feedback, message] = useState("");
  return (
    <div>
      <p>
        Порядок действий · {done.length} / {puzzle.order.length}
      </p>
      <ol>
        {done.map((i) => (
          <li key={i}>{puzzle.controls[i]}</li>
        ))}
      </ol>
      <div className="field-actions">
        {puzzle.controls.map((name, i) => (
          <button
            key={name}
            disabled={done.includes(i)}
            onClick={() => {
              if (puzzle.order[done.length] !== i) {
                message(
                  "Не в таком порядке. Уже выполненные действия сохранены.",
                );
                return;
              }
              step((a) => [...a, i]);
              message("");
              if (done.length + 1 === puzzle.order.length) pass();
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div role="status">{feedback}</div>
    </div>
  );
}
function Crossing({ puzzle, pass }: { puzzle: CrossingPuzzle } & Pass) {
  const [path, route] = useState([puzzle.start]);
  const [feedback, message] = useState("");
  const pos = path.at(-1)!;
  return (
    <div>
      <p>Отмечайте соседние клетки. Можно вернуться на предыдущую.</p>
      <div
        className="field-grid"
        style={{ gridTemplateColumns: `repeat(${puzzle.size},1fr)` }}
      >
        {Array.from({ length: puzzle.size ** 2 }, (_, i) => {
          const blocked = puzzle.blocked.includes(i),
            isStart = i === puzzle.start,
            isExit = i === puzzle.finish;
          return (
            <button
              key={i}
              data-blocked={blocked}
              data-path={path.includes(i)}
              data-pos={i === pos}
              data-finish={isExit}
              aria-label={`Ряд ${Math.floor(i / puzzle.size) + 1}, секция ${(i % puzzle.size) + 1}${blocked ? ", закрыта" : isStart ? ", вход" : isExit ? ", выход" : ""}`}
              onClick={() => {
                if (path.at(-2) === i) {
                  route((a) => a.slice(0, -1));
                  message("");
                  return;
                }
                if (blocked) {
                  message("Секция повреждена. Обойдите её.");
                  return;
                }
                if (!reachStep(pos, i, puzzle.size) || path.includes(i)) {
                  message("Нужен соседний свободный участок.");
                  return;
                }
                route((a) => [...a, i]);
                message("");
              }}
            >
              {blocked
                ? "×"
                : isStart
                  ? "Вход"
                  : isExit
                    ? "Выход"
                    : path.includes(i)
                      ? "•"
                      : "·"}
            </button>
          );
        })}
      </div>
      <div className="field-actions">
        <button
          onClick={() => {
            route([puzzle.start]);
            message("");
          }}
        >
          Сбросить схему
        </button>
        <button
          className="field-primary"
          disabled={pos !== puzzle.finish}
          onClick={pass}
        >
          Подтвердить проход
        </button>
      </div>
      <div role="status">{feedback}</div>
    </div>
  );
}
const labels: Record<FieldPuzzle["kind"], string> = {
  radio: "Связь",
  evidence: "Сверка улик",
  sequence: "Полевой пульт",
  crossing: "Схема перехода",
};
export function FieldPanel() {
  const task = useFieldTask((s) => s.task);
  return task ? <CurrentFieldPanel key={task.id} task={task} /> : null;
}
function CurrentFieldPanel({
  task,
}: {
  task: NonNullable<ReturnType<typeof useFieldTask.getState>["task"]>;
}) {
  const [confirm, setConfirm] = useState(false);
  const { puzzle, id } = task;
  const pass = () => closeFieldTask(id, "success"),
    cancel = () => closeFieldTask(id, "cancel");
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          className="dialog field-panel"
          onKeyDown={(e) => {
            if (e.key !== "Escape") e.stopPropagation();
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (confirm) setConfirm(false);
            else cancel();
          }}
        >
          <button type="button" className="dialog-close" aria-label="Закрыть окно" onClick={()=>confirm?setConfirm(false):cancel()}><X size={19} aria-hidden="true"/></button>
          <div className="field-label">{labels[puzzle.kind]}</div>
          <Dialog.Title>{puzzle.title}</Dialog.Title>
          <Dialog.Description>{puzzle.clue}</Dialog.Description>
          <div hidden={confirm}>
            {puzzle.kind === "radio" ? (
              <Receiver key={id} puzzle={puzzle} pass={pass} />
            ) : puzzle.kind === "evidence" ? (
              <Evidence key={id} puzzle={puzzle} pass={pass} />
            ) : puzzle.kind === "sequence" ? (
              <Mechanism key={id} puzzle={puzzle} pass={pass} />
            ) : (
              <Crossing key={id} puzzle={puzzle} pass={pass} />
            )}
            <div className="field-actions">
              <button className="field-close" onClick={cancel}>
                Отложить задание
              </button>
              {task.skip && (
                <button
                  className="field-close"
                  onClick={() => setConfirm(true)}
                >
                  Пропустить задание
                </button>
              )}
            </div>
          </div>
          {confirm && (
            <section aria-label="Подтверждение пропуска">
              <p>
                Пропуск сохранится в кампании. Выбор по сюжету останется за
                вами.
              </p>
              <div className="field-actions">
                <button autoFocus onClick={() => setConfirm(false)}>
                  Продолжить задание
                </button>
                <button onClick={() => closeFieldTask(id, "skip")}>
                  Подтвердить пропуск
                </button>
              </div>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
