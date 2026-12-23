import notices from "../docs/NOTICES.txt?raw";
document.head.appendChild(document.createComment(notices));
import "@fontsource/anton/latin-400.css";
import "./ui/style.css";
import { createRoot } from "react-dom/client";
const root = createRoot(document.getElementById("root")!);
import("./engine/rendererStartup").then(async ({initializeRenderer})=>{await initializeRenderer();return import("./App");})
  .then(async ({ App, recover }) => {
    await recover();
    root.render(<App />);
  })
  .catch((e) => {
    console.error(e);
    if(document.getElementById("game")?.dataset.backendSelection==="webgpu"){const url=new URL(location.href);url.searchParams.set("renderer","webgl");location.replace(url);return;}
    root.render(
      <p>
        Не удалось запустить игру. Проверьте поддержку WebGL/WebGPU и аппаратное
        ускорение браузера.
      </p>,
    );
  });
