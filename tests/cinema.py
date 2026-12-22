from episode_fixture import trigger_crash
"""Render the production prologue offline with both shadow modes."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "dist/index.html"
shots = [("ДВА МЕСЯЦА", "ward"),("87,6 МГц", "receiver")]

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    for mobile in [False, True]:
        page = browser.new_page(offline=True, viewport=({"width":390,"height":844}
                                if mobile else {"width":1200,"height":675}),
                                reduced_motion="reduce" if mobile else "no-preference")
        failures = []
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.on("console", lambda msg: failures.append(msg.text) if msg.type == "error" else None)
        page.route("http://localhost/", lambda route: route.fulfill(path=html,content_type="text/html"))
        page.add_init_script(f"localStorage.setItem('ds.shadows','{str(not mobile).lower()}')")
        page.goto("http://localhost/")
        page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
            sessionStorage.removeItem("fixture")}""")
        trigger_crash(page)
        pause = page.get_by_role("button", name="Пауза", exact=True)
        pause.click()
        for i, (heading, name) in enumerate(shots):
            page.get_by_role("heading", name=heading, exact=False).wait_for()
            page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            assert page.locator("#film p").inner_text().strip()
            assert page.get_by_role("button", name="Продолжить", exact=True).get_attribute("aria-pressed") == "true"
            if os.environ.get("DAWN_FILM_PROOFS"):
                page.screenshot(path=f"{os.environ['DAWN_FILM_PROOFS']}/{name}-{int(mobile)}.png")
            if i < len(shots)-1:
                page.keyboard.press("ArrowRight")
        page.keyboard.press("ArrowLeft")
        page.get_by_role("heading", name="ДВА МЕСЯЦА", exact=False).wait_for()
        page.keyboard.press("Escape")
        page.wait_for_selector("#hud")
        page.wait_for_function("document.querySelector('#wave').innerText.includes('Лазарет лагеря')")
        assert not failures, failures
        page.close()
        print(f"PASS two post-impact camp shots, pause, rewind and return to gameplay ({'portrait, reduced motion' if mobile else 'landscape, shadows'})")
    browser.close()
