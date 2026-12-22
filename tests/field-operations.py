"""Browser acceptance for actual physical expedition actions and the optional convoy."""
from pathlib import Path
import math
import os
import re
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save,start_at_bus

html=Path(os.environ.get("DAWN_TEST_HTML",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1100,"height":700})
    page.set_default_timeout(50000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    def load(s,p=None):
        if p:s["player"].update(**p,car=-1)
        s["floor"]=1; s["lift"]=0; s["zombies"]=[]; s["people"]=[]
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    def button(name):return page.get_by_role("button",name=name,exact=True)
    def target():
        page.keyboard.press("j")
        text=page.get_by_text("Следующее действие [E]:",exact=False).inner_text()
        x,z=map(int,re.search(r"Следующее действие \[E\]:[^\n]*X (-?\d+) Z (-?\d+)",text).groups())
        button("Вернуться").click()
        return {"x":x,"z":z}
    page.goto("http://localhost/")
    old=start_at_bus(page,"dawn",load)
    old["choices"]=[True]*13
    old["journey"].update(choices=[],stage=0,walked=0,driven=0)
    load(old,old["waypoints"][12])
    page.keyboard.press("j")
    button("Дождаться попутной колонны").click()
    button("Поехать пассажиром").click()
    page.wait_for_function("document.querySelector('#message')?.textContent.includes('КОЛОННА')")
    traveled=raw_save(page)
    assert not traveled["journey"]["choices"] and traveled["journey"]["stage"]==0
    assert traveled["journey"]["walked"]==0 and traveled["journey"]["driven"]==0
    assert any(k.startswith("exp-ride:0:") for k in traveled["collected"])
    first=old["expeditionWaypoints"][0][0]
    player=traveled["player"]
    assert 60 < math.hypot(first["x"]-player["x"],first["z"]-player["z"]) < 400
    print("PASS optional convoy leaves real local task and preserves actual-driving stats",flush=True)
    repair=traveled
    repair["journey"].update(choices=[True]*26,stage=2)
    repair["supplies"]["parts"]=2
    post=repair["expeditionWaypoints"][26][-1]
    load(repair,post)
    a=target()
    load(repair,a)
    page.keyboard.press("e")
    page.wait_for_function("document.querySelector('#message')?.textContent.includes('Нижний ввод')")
    read=raw_save(page)
    assert "exp-op:26:0" in read["collected"] and len(read["journey"]["choices"])==26
    b=target()
    assert math.hypot(a["x"]-b["x"],a["z"]-b["z"])>7
    load(read,b)
    page.keyboard.press("e")
    button("Включить безопасный резерв · −1 деталь").click()
    fixed=raw_save(page)
    assert fixed["supplies"]["parts"]==1 and "field:solved:remote:26" in fixed["collected"]
    load(fixed,post)
    page.keyboard.press("q")
    page.get_by_role("heading",name="Пока не стемнело",exact=False).wait_for()
    assert len(raw_save(page)["journey"]["choices"])==26
    print("PASS two physical targets, E, saved resource payment and original final choice",flush=True)
    # The next operation must have the actual recovered item, even after reload.
    item=fixed
    item["journey"].update(choices=[True]*3,stage=2)
    post3=item["expeditionWaypoints"][3][-1]
    load(item,post3)
    pickup=target()
    load(item,pickup)
    page.keyboard.press("e")
    page.wait_for_function("document.querySelector('#message')?.textContent.includes('настоящий стук')")
    carrying=raw_save(page)
    assert "exp-cargo:3" in carrying["collected"]
    handoff=target()
    load(carrying,handoff)
    page.keyboard.press("e")
    page.wait_for_function("document.querySelector('#message')?.textContent.includes('два человека')")
    receipt=raw_save(page)
    assert "exp-cargo:3" not in receipt["collected"]
    assert "field:solved:remote:3" in receipt["collected"]
    print("PASS actual cargo recovered, kept in save, and delivered at separate object",flush=True)
    assert not errors,errors
    browser.close()
