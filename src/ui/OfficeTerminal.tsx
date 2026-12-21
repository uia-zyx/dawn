import { useState } from "react";
import {
  officeAnswer,
  officeStops,
  type OfficeChallenge,
} from "../config/office";
import "./officeTerminal.css";

export function OfficeTerminal({
  stop,
  round,
  advance,
}: {
  stop: number;
  round: number;
  advance: () => void;
}) {
  const station = officeStops[stop],
    challenge = station.actions[round];
  return (
    <Desk
      key={stop + ":" + round}
      station={stop}
      round={round}
      challenge={challenge}
      total={station.actions.length}
      advance={advance}
    />
  );
}
function Desk({
  station,
  round,
  challenge,
  total,
  advance,
}: {
  station: number;
  round: number;
  challenge: OfficeChallenge;
  total: number;
  advance: () => void;
}) {
  const [picked, select] = useState<string[]>([]),
    [typed, type] = useState(""),
    [result, confirm] = useState<"ok" | "no" | null>(null);
  const values = challenge.mode === "text" ? [typed] : picked;
  const title = officeStops[station].place;
  return (
    <div
      className="office-terminal"
      data-testid="office-terminal"
      role="region"
      aria-label="Городской терминал"
    >
      <div className="desk-bar">
        <span>● СЕТЬ СЕВЕРОРЕЧЬЯ</span>
        <span>
          {station + 1}/{officeStops.length} · {round + 1}/{total}
        </span>
      </div>
      <div className="desk-main">
        <aside>
          <div className="desk-eyebrow">Рабочее место</div>
          <strong>{title}</strong>
          <div className="desk-eyebrow">Справочные записи</div>
          {challenge.records.map(([label, value]) => (
            <dl key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </dl>
          ))}
        </aside>
        <section>
          <div className="desk-eyebrow">
            {challenge.mode === "text"
              ? "Поле протокола"
              : challenge.mode === "sequence"
                ? "Редактор порядка"
                : "Рабочая заявка"}
          </div>
          <h3>{challenge.title}</h3>
          <p>{challenge.prompt}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (result !== "ok")
                confirm(officeAnswer(challenge, values) ? "ok" : "no");
            }}
          >
            {challenge.mode === "text" ? (
              <label className="desk-field">
                Значение{" "}
                <input
                  autoComplete="off"
                  disabled={result === "ok"}
                  value={typed}
                  onChange={(e) => {
                    type(e.target.value);
                    confirm(null);
                  }}
                />
              </label>
            ) : (
              <div className="desk-options">
                {challenge.options?.map((option) => (
                  <button
                    type="button"
                    key={option}
                    aria-pressed={picked.includes(option)}
                    disabled={result === "ok"}
                    onClick={() => {
                      confirm(null);
                      select((prev) =>
                        challenge.mode === "select"
                          ? [option]
                          : prev.includes(option)
                            ? prev.filter((v) => v !== option)
                            : [...prev, option],
                      );
                    }}
                  >
                    {challenge.mode === "sequence" && picked.includes(option)
                      ? picked.indexOf(option) + 1 + ". "
                      : ""}
                    {option}
                  </button>
                ))}
              </div>
            )}
            {result && (
              <div className={"desk-feedback " + result} aria-live="polite">
                {result === "ok"
                  ? challenge.feedback
                  : "Данные не сошлись. Перечитайте справочные записи и исправьте ответ."}
              </div>
            )}
            <div className="desk-actions">
              {result === "ok" ? (
                <button type="button" onClick={advance}>
                  {round + 1 === total ? "Завершить задачу" : "Следующий лист"}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!values.length || !values[0].trim()}
                >
                  {challenge.mode === "sequence"
                    ? "Проверить порядок"
                    : "Проверить ответ"}
                </button>
              )}
              {challenge.mode === "sequence" && result !== "ok" && (
                <button
                  type="button"
                  onClick={() => {
                    select([]);
                    confirm(null);
                  }}
                >
                  Сбросить порядок
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
