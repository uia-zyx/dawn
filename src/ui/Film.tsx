import { useUI } from "./store";
import { nextShot, previousShot, toggleFilmPause } from "../engine/cinema";
export function Film() {
  const f = useUI((s) => s.film);
  if (!f) return null;
  return (
    <section id="film" aria-label="Сюжетная сцена">
      <div className="slate">
        87.6 МГц　 /　 {f.index + 1} — {f.total}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <h2 key={f.index}>{f.heading}</h2>
        <p>{f.subtitle}</p>
      </div>
      <footer>
        <button disabled={f.index === 0} onClick={previousShot}>Назад</button>
        <button aria-pressed={f.paused} onClick={toggleFilmPause}>
          {f.paused ? "Продолжить" : "Пауза"}
        </button>
        <button onClick={() => nextShot()}>Далее　 ↵</button>
        <button onClick={() => nextShot(true)}>Пропустить　 Esc</button>
      </footer>
    </section>
  );
}
