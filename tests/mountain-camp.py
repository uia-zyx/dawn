from pathlib import Path
import math,shutil,os
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save, drive_to_crash
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1240,"height":820})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(30000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=Path(__file__).resolve().parents[1]/"dist/index.html",content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    s=raw_save(page)
    marks=s["episodeWaypoints"]
    assert "Ущелье Каменный Лог" not in page.locator("#worldInfo").inner_text()
    s["episode"]["step"]=1
    s["player"].update(**marks[1],car=-1)
    load(s)
    drive_to_crash(page)
    page.wait_for_selector("#film")
    page.keyboard.press("Escape")
    page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('Ущелье Каменный Лог')")
    assert "СНЕЖНЫЕ СКАЛЫ" not in page.locator("#worldInfo").inner_text()
    camp=raw_save(page)
    assert camp["episode"]["step"]==2
    assert camp["episodeWaypoints"]==marks
    if os.environ.get("DAWN_CAMP_SHOTS"):page.screenshot(path=str(Path(os.environ["DAWN_CAMP_SHOTS"])/"inside.png"))
    camp["episode"]["step"]=5
    camp["player"].update(**marks[4],car=-1)
    load(camp)
    page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('Ущелье Каменный Лог')")
    page.wait_for_timeout(500)
    if os.environ.get("DAWN_CAMP_SHOTS"):page.screenshot(path=str(Path(os.environ["DAWN_CAMP_SHOTS"])/"exterior.png"))
    page.keyboard.down("s")
    page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/s)?.[1])>=z",arg=math.ceil(marks[4]["z"]+3.1))
    page.keyboard.up("s")
    page.keyboard.press("Escape")
    after=raw_save(page)
    assert math.hypot(after["player"]["x"]-marks[4]["x"],after["player"]["z"]-marks[4]["z"])>2,after["player"]
    camp["player"].update(x=marks[4]["x"]-59,z=marks[4]["z"]-33)
    load(camp)
    page.wait_for_timeout(1200)
    if os.environ.get("DAWN_CAMP_SHOTS"):page.screenshot(path=str(Path(os.environ["DAWN_CAMP_SHOTS"])/"rim.png"))
    assert not errors,errors
    print("Mountain camp after crash and old coordinates confirmed in browser; walked outside.")
