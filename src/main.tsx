import notices from "../docs/NOTICES.txt?raw";
document.head.appendChild(document.createComment(notices));
import "@fontsource/anton/latin-400.css";
import "./ui/style.css";
import { createRoot } from "react-dom/client";
const root = createRoot(document.getElementById("root")!);
import("./App")
  .then(async ({ App, recover }) => {
    await recover();
    root.render(<App />);
  })
  .catch((e) => {
    console.error(e);
    root.render(
      <p>
        Не удалось запустить игру. Проверьте поддержку WebGL и аппаратное
        ускорение браузера.
      </p>,
    );
  });
