"""Browser integration for the in-world field waypoint and interactive receiver."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus
from field_fixture import solve_radio

html=Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1080,"height":740})
    page.set_default_timeout(30_000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem('fixture')}""")
    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    key=page.keyboard.press
    page.goto("http://localhost/")
    s=start_at_bus(page,"dawn",load)
    goal=page.locator("#wave")
    assert "Осмотр" in goal.inner_text()
    s["player"].update(x=float(goal.get_attribute("data-world-x")),z=float(goal.get_attribute("data-world-z")))
    assert abs(s["player"]["x"]-s["waypoints"][0]["x"])+abs(s["player"]["z"]-s["waypoints"][0]["z"])>8
    load(s)
    key("q")
    page.get_by_role("button",name="Отметить находку").click()
    s=read()
    assert "field:trace:legacy:0" in s["collected"]
    s["player"].update(s["waypoints"][0])
    load(s)
    key("q")
    panel=page.locator(".field-panel")
    panel.wait_for()
    if os.environ.get("DAWN_RADIO_SHOT"):
        page.screenshot(path=os.environ["DAWN_RADIO_SHOT"])
    key("Escape")
    assert not panel.count() and "field:solved:legacy:0" not in read()["collected"]
    key("q")
    solve_radio(page,try_bad=True)
    assert "field:solved:legacy:0" in read()["collected"]
    assert not read()["choices"]
    load(read())
    key("q")
    page.get_by_role("button",name="Перевязать водителя").click()
    assert read()["choices"]==[True]
    assert not errors, errors
    print("PASS independent trace waypoint; wrong radio setting rejected; tuning and choice survive reload",flush=True)
    browser.close()
