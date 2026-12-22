import { useUI } from "./store";
import { nextShot, previousShot, toggleFilmPause } from "../engine/cinema";
import { subtitleSpeaker } from "../config/filmBlocking";
import "./film.css";

export function Film() {
  const f = useUI((s) => s.film);
  if (!f) return null;
  const { speaker, text } = subtitleSpeaker(f.subtitle);
  return (
    <section id="film" className="film-player" aria-label="Сюжетная сцена">
      <div className="slate">
        <span>Сюжетная сцена</span>
        <span>
          {f.index + 1} / {f.total}
        </span>
        <span className="film-time">{f.paused?"Пауза":(f.remaining??0)+" с"}</span>
      </div>
      <div className="film-transcript" aria-live="polite" aria-atomic="true">
        <h2>{f.heading}</h2>
        <p>
          {speaker && <strong>{speaker}: </strong>}
          {text}
        </p>
      </div>
      <div className="film-progress" aria-hidden="true"><i /></div>
      <footer>
        <button disabled={f.index === 0} onClick={previousShot}>
          Назад
        </button>
        <button aria-pressed={f.paused} onClick={toggleFilmPause}>
          {f.paused ? "Продолжить" : "Пауза"}
        </button>
        <button onClick={() => nextShot()}>
          Далее<kbd aria-hidden="true">↵</kbd>
        </button>
        <button onClick={() => nextShot(true)}>
          Пропустить<kbd aria-hidden="true">Esc</kbd>
        </button>
      </footer>
    </section>
  );
}
