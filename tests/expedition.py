from field_fixture import solve_final, solve_post
from episode_fixture import start_at_bus
"""Offline production: save migration, checkpoint sequence, map and distant finale."""
from copy import deepcopy
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":960,"height":540})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem('fixture')}""")
    key = page.keyboard.press
    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def select():
        page.locator('#actions button').first.click()
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector('#hud')
    def position(s,p):
        s["floor"]=1
        s["lift"]=0
        s["player"].update(x=p["x"],z=p["z"],car=-1)
    page.goto("http://localhost/")
    old=start_at_bus(page,"dawn",load)
    way = old["expeditionWaypoints"]
    assert len(way)==72
    old.pop("journey")
    old["choices"]=[True]*13
    position(old,way[0][0])
    load(old)
    page.wait_for_function("document.querySelector('#kills').innerText.includes('ГЛАВА 1/3')")
    key("m")
    page.get_by_role("button",name="Маршрут",exact=True).click()
    page.locator(".atlas[data-overview=true]").wait_for()
    assert "3 главы" in page.locator(".atlas header").inner_text()
    page.get_by_role("button",name="Местность",exact=True).click()
    page.get_by_role("button",name="Цель",exact=True).click()
    key("m")
    key("q")
    page.get_by_role("button",name="Взять улику",exact=True).click()
    first=read()
    assert first["journey"]["stage"]==1 and not first["journey"]["choices"]
    position(first,way[0][-1])
    load(first)
    key("q")
    solve_post(page)
    page.get_by_role("button",name="Снять копию знаков",exact=True).click()
    page.get_by_text("Копия даёт Мире материал для сверки с записью.",exact=False).wait_for()
    select()
    first=read()
    assert first["journey"]["choices"]==[False] and not first["journey"]["stage"]
    assert any(c.get("style")=="pickup" and c["fuel"]>=94 for c in first["cars"])
    print("PASS old save, overview, first clue, decision and vehicle provisioning")
    key("w")
    page.keyboard.down("w")
    page.wait_for_timeout(650)
    page.keyboard.up("w")
    key("Escape")
    moved=read()
    assert moved["journey"]["walked"]>0
    assert math.hypot(moved["player"]["x"]-first["player"]["x"], moved["player"]["z"]-first["player"]["z"])>.1
    key("Escape")
    # Emulate saved locations reached after driving. The unit test separately
    # verifies road geometry and distance through the real procedural generator.
    for index,name in [(23,"БЕЛАЯ ЛИНИЯ"),(47,"ПРАВО НА ГОЛОС")]:
        s=deepcopy(first)
        s["journey"]["choices"]=[True]*index
        s["journey"]["stage"]=2
        position(s,way[index][-1])
        load(s)
        key("q")
        solve_post(page)
        select()
        page.get_by_role("button",name="Дальше по маршруту",exact=True).click()
        page.get_by_role("heading",name=name,exact=False).wait_for()
        key("Escape")
        page.get_by_text("Фактически:",exact=False).wait_for()
        select()
    print("PASS chapter transitions and distance counter")
    s=deepcopy(first)
    s["journey"]["choices"]=[True]*71
    s["journey"]["stage"]=2
    s["collected"]+=["tape:1:0","tape:2:0","tape:3:0"]
    position(s,way[-1][-1])
    load(s)
    page.wait_for_function("x=>document.querySelector('#worldInfo').textContent.includes('X '+x)", arg=math.floor(way[-1][-1]["x"]))
    key("q")
    solve_post(page)
    page.get_by_role("button",name="Открыть каналы финала").click()
    solve_final(page)
    for name in ["Тишина","Бумажные звёзды","Новый рассвет","Последний поезд"]:
        page.get_by_role("button",name=name,exact=True).wait_for()
    page.get_by_role("button",name="Новый рассвет",exact=True).click()
    assert read()["ending"]=="Новый рассвет" and len(read()["journey"]["choices"])==72
    key("Escape")
    select()
    page.wait_for_function("document.querySelector('#wave').textContent==='Новый рассвет'")
    print("PASS far-world rendering, final choice and ending persistence")
    lose=deepcopy(first)
    lose["journey"]["choices"]=[True]*22
    position(lose,way[22][0])
    lose["player"]["hp"]=1
    lose["elapsed"]=2.96
    lose["vitals"]["bleeding"]=True
    load(lose)
    page.get_by_role("heading",name="Экспедиция прервана").wait_for()
    select()
    assert len(read()["journey"]["choices"])==22 and read()["player"]["hp"]>=75
    assert not errors, errors
    print("PASS far checkpoint respawn preserves campaign decisions")
    browser.close()
