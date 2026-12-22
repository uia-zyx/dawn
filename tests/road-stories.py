"""Exercise the expedition's optional roadside encounters on the production game."""
from copy import deepcopy
from pathlib import Path
import math
import os
import re
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus
from field_fixture import tune_radio

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":1100,"height":700})
    page.set_default_timeout(50000)
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    page.route("http://localhost/", lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
      sessionStorage.removeItem('fixture')}""")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def place(s,p):
        s["floor"]=1; s["lift"]=0; s["zombies"]=[]; s["people"]=[]
        s["player"].update(x=p["x"],z=p["z"],car=-1)
    def discover(s,index,title):
        target=s["expeditionWaypoints"][index][-1]
        place(s,target)
        s["journey"].update(choices=[True]*index,stage=2)
        s["collected"].append("field:solved:remote:"+str(index))
        load(s)
        page.keyboard.press("q")
        page.get_by_role("button",name="Побочное дело: "+title,exact=True).click()
        info=page.get_by_text("Бирюзовая метка на мини-карте.",exact=False).inner_text()
        x,z=map(int,re.search(r"X (-?\d+) Z (-?\d+)",info).groups())
        assert 5<=math.hypot(target["x"]-x,target["z"]-z)<36
        page.get_by_role("button",name="Отметить в журнале",exact=True).click()
        result=read()
        place(result,{"x":x,"z":z})
        load(result)
        page.keyboard.press("e")
        page.get_by_role("heading",name=title,exact=True).wait_for()
        return result

    page.goto("http://localhost/")
    old=start_at_bus(page,"dawn",load)
    old["choices"]=[True]*13
    old["supplies"]["water"]=4
    first=discover(deepcopy(old),0,"Четыре кружки")
    if os.environ.get("DAWN_ROAD_STORY_SHOTS"):
        page.screenshot(path=str(Path(os.environ["DAWN_ROAD_STORY_SHOTS"])/"four-mugs.png"))
    page.get_by_role("button",name="Оставить бутылку воды · −1",exact=True).click()
    finished=read()
    assert finished["supplies"]["water"]==3
    assert finished["journey"]["choices"]==[]
    assert "roadstory:four-mugs:a" in finished["collected"]
    load(finished)
    page.keyboard.press("e")
    assert not page.get_by_role("button",name="Оставить бутылку воды · −1",exact=True).count()
    page.keyboard.press("j")
    page.get_by_text("Вода оставлена у четырёх кружек",exact=False).wait_for()

    second=discover(finished,5,"Окно тишины")
    page.get_by_role("button",name="Проверить на месте",exact=True).click()
    panel=page.locator(".field-panel")
    tune_radio(panel,942)
    panel.get_by_role("button",name="Поймать сигнал",exact=True).click()
    assert "Это не рабочий канал" in panel.locator("div[role=status]").inner_text()
    tune_radio(panel,943)
    panel.get_by_role("button",name="Поймать сигнал",exact=True).click()
    panel.wait_for(state="hidden")
    page.get_by_text("Из журнала: Вода оставлена у четырёх кружек",exact=False).wait_for()
    page.get_by_role("button",name="Передать условный знак",exact=True).click()
    result=read()
    assert "roadstory:quiet-window:ready" in result["collected"]
    assert "roadstory:quiet-window:a" in result["collected"]
    assert result["supplies"]["water"]==4 and len(result["journey"]["choices"])==5
    assert not errors,errors
    browser.close()
    print("PASS optional lead, marker coordinates, physical interaction, saved resource cost and tuned reply")
