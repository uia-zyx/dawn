"""Production entry point: peaceful city, crash, hospital camp and playable escape."""
from copy import deepcopy
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

html=Path(__file__).resolve().parents[1]/"dist/index.html"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1080,"height":770})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",sessionStorage.fixture);
        sessionStorage.removeItem("fixture");}""")
    key=page.keyboard.press
    def load(s,p=None):
        s=deepcopy(s)
        if p:s["player"].update(**p,car=-1)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    def screenshot(label):
        loc=os.environ.get("DAWN_EPISODE_SHOTS")
        if loc:page.screenshot(path=Path(loc,label+".png"))
    def click(text):
        page.get_by_role("button",name=text,exact=True).click()
    def goal(text):
        page.wait_for_function("s=>document.getElementById('wave')?.innerText.includes(s)",arg=text)
    def q(text):
        key("q")
        click(text)
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    goal("Городская мастерская")
    start=raw_save(page)
    assert start["episode"]["step"]==0 and not start["zombies"] and not start["choices"]
    assert len(start["people"])>=5
    assert page.locator("#ammoPanel").is_hidden()
    page.wait_for_timeout(400)
    # From the initial hall, step to the real front door and use it to leave.
    page.keyboard.down("s")
    page.wait_for_function("document.querySelector('#tip')?.innerText.includes('ДВЕРЬ')")
    page.keyboard.up("s")
    key("e")
    page.keyboard.down("s")
    page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",
       arg=math.ceil(start["player"]["z"]+3.1))
    page.keyboard.up("s")
    key("Escape")
    walked=raw_save(page)
    assert walked["player"]["z"]>start["player"]["z"]+3,(start["player"],walked["player"])
    assert not walked["zombies"] and any("door:" in o for o in walked["openDoors"])
    key("Escape")
    page.wait_for_timeout(280)
    screenshot("Утро в мирном городе")
    marks=start["episodeWaypoints"]
    assert math.hypot(marks[0]["x"]-start["player"]["x"],marks[0]["z"]-start["player"]["z"])>50
    load(walked,marks[0])
    q("Закончить рабочую смену")
    goal("Переход у дома")
    step1=raw_save(page)
    assert step1["episode"]["step"]==1 and not step1["zombies"] and step1["dayTime"]>=17
    load(step1,marks[1])
    q("Пойти домой")
    page.get_by_role("heading",name="ПОСЛЕ СМЕНЫ",exact=False).wait_for()
    key("ArrowRight")
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for()
    key("Escape")
    goal("Лазарет лагеря")
    camp=raw_save(page)
    assert camp["episode"]["step"]==2 and len(camp["people"])>=8
    assert camp["zombies"] or camp["restingPacked"]
    assert camp["player"]["hp"]==82
    page.wait_for_timeout(320)
    screenshot("После пробуждения в лагере")
    load(camp,marks[2])
    q("Поговорить с Ниной")
    goal("Стол дежурного")
    step3=raw_save(page)
    assert step3["episode"]["step"]==3
    outside=marks[4]
    inside={"x":outside["x"],"z":outside["z"]-6.2}
    load(step3,inside)
    page.keyboard.down("s")
    page.wait_for_timeout(1300)
    page.keyboard.up("s")
    key("Escape")
    locked=raw_save(page)
    assert locked["player"]["z"]<outside["z"]-4.1,(locked["player"],outside)
    load(step3,marks[3])
    q("Прочитать журнал и взять ключ")
    goal("Служебная тропа")
    unlocked=raw_save(page)
    assert unlocked["episode"]["step"]==4
    load(unlocked,inside)
    page.keyboard.down("s")
    page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",
       arg=math.ceil(outside["z"]-2.3))
    page.keyboard.up("s")
    key("Escape")
    escaped=raw_save(page)
    assert escaped["player"]["z"]>outside["z"]-2.7,(escaped["player"],outside)
    load(escaped,outside)
    q("Выйти из лагеря")
    goal("Разбитая машина эвакуации")
    step5=raw_save(page)
    load(step5,marks[5])
    page.wait_for_timeout(300)
    screenshot("Расследование после побега")
    q("Забрать рацию и продолжить поиски")
    goal("У разбитого автобуса")
    finished=raw_save(page)
    assert finished["episode"]["step"]==6 and not finished["choices"]
    load(finished)
    goal("У разбитого автобуса")
    assert not errors,errors
    print("PASS city door, work, return, crash, coma, camp patients, locked service gate, physical escape, clue and continuation")
    browser.close()
