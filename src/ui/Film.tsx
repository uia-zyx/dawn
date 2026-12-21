import { useUI } from "./store";
import { nextShot } from "../engine/cinema";
export function Film() {
  const f = useUI((s) => s.film);
  if (!f) return null;
  return (
    <section id="film" key={f.index}>
      <div className="slate">
        87.6 МГц　 /　 {f.index + 1} — {f.total}
      </div>
      <h2>{f.heading}</h2>
      <p>{f.subtitle}</p>
      <footer>
        <button onClick={() => nextShot()}>Далее　 ↵</button>
        <button onClick={() => nextShot(true)}>Пропустить　 Esc</button>
      </footer>
    </section>
  );
}
