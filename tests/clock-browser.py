"""Measure the live game's elapsed time using an intentionally delayed RAF.
This is a software WebGL/browser regression, not a GPU benchmark."""
from pathlib import Path
import math,os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    for fps in [15,30,60]:
        page=browser.new_page(offline=True,viewport={"width":720,"height":480})
        page.set_default_timeout(60000)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
        page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
        page.add_init_script(f"""localStorage.setItem('ds.shadows','false');
            const cadence={1000/fps};window.__rafTimes=[];window.requestAnimationFrame=cb=>setTimeout(()=>{{const t=performance.now();window.__rafTimes.push(t);cb(t);}},cadence);
            window.cancelAnimationFrame=id=>clearTimeout(id);
        """)
        page.goto("http://localhost/");page.fill(".seed input","dawn");page.click("#start")
        page.wait_for_selector("#worldInfo")
        page.wait_for_timeout(3800)
        page.keyboard.press("Escape")
        before=raw_save(page)
        page.keyboard.press("Escape")
        start=page.evaluate("window.__rafTimes=[];performance.now()")
        page.wait_for_timeout(4000)
        page.keyboard.press("Escape")
        stop=page.evaluate("performance.now()")
        frames=page.evaluate("window.__rafTimes")
        after=raw_save(page)
        wall=(stop-start)/1000
        actual=after["elapsed"]-before["elapsed"]
        # A software renderer may be much slower than the requested cap.
        # The clock intentionally does not catch up more than 200 ms per
        # callback. Report actual frame cadence to distinguish that case.
        active=[t for t in frames if start<=t<=stop]
        expected=sum(min(.2,(b-a)/1000) for a,b in zip([start]+active,active))
        actual_fps=len(active)/wall
        print("CAP",fps,"actual FPS",round(actual_fps,1),"wall",round(wall,3),"simulation",round(actual,3),"rate",round(actual/wall,3),"budget",round(expected,3),flush=True)
        assert actual>.7*expected and actual<expected+.40,(fps,actual,expected,wall)
        if expected>wall*.86: assert .79<actual/wall<1.14,(fps,actual,wall)
        assert active
        # Paused world cannot accumulate simulation catch-up.
        page.wait_for_timeout(800)
        assert raw_save(page)["elapsed"]==after["elapsed"]
        assert not errors,errors
        page.close()
    browser.close()
