"""Offline production: story dog joins at escape, commands, feeding and save."""
from pathlib import Path
from copy import deepcopy
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_HTML",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1200,"height":820})
    page.set_default_timeout(50000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem('fixture');}""")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    original=raw_save(page)
    assert not original.get("pet")
    s=deepcopy(original)
    s["episode"]["step"]=4;s["episode"]["campCheck"]=True
    mark=s["episodeWaypoints"][4]
    s["player"].update(x=mark["x"],z=mark["z"],car=-1,hp=100)
    s.update(floor=1,lift=0,people=[],zombies=[],cars=[])
    load(s)
    page.keyboard.press("q")
    page.get_by_text("Выйти из лагеря",exact=True).click()
    page.wait_for_selector("button[aria-label='Питомец · Барс']")
    adopted=raw_save(page)
    assert adopted["episode"]["step"]==5 and adopted["pet"]["name"]=="Барс"
    page.get_by_role("button",name="Питомец · Барс").click()
    page.get_by_role("button",name="Ждать здесь").click()
    wait=raw_save(page)
    assert wait["pet"]["waiting"]
    # Save/reload wounded companion near the player; a ration can restore it.
    wait["pet"].update(hp=50,x=wait["player"]["x"]+1,z=wait["player"]["z"])
    wait["supplies"]["food"]=3
    load(wait)
    page.get_by_role("button",name="Питомец · Барс").click()
    page.get_by_role("button",name="Поделиться пайком").click()
    fed=raw_save(page)
    assert fed["pet"]["hp"]==85 and fed["supplies"]["food"]==2
    page.get_by_role("button",name="Питомец · Барс").click()
    page.get_by_role("button",name="Позвать за собой").click()
    assert not raw_save(page)["pet"]["waiting"]
    if os.environ.get("DAWN_PET_SHOT"):
        page.wait_for_timeout(650)
        page.screenshot(path=os.environ["DAWN_PET_SHOT"])
    # The same companion is available to older post-camp saves without
    # restarting or moving the main quest.
    legacy=deepcopy(fed);legacy.pop("pet");legacy["episode"]["step"]=6
    load(legacy)
    page.keyboard.press("j")
    page.get_by_role("button",name="Встреча на обочине · Барс").click()
    page.get_by_role("button",name="Взять Барса с собой").click()
    result=raw_save(page)
    assert result["pet"]["name"]=="Барс" and result["episode"]["step"]==6
    assert not errors,errors
    browser.close()
    print("PASS story escape adoption, waiting, meal, save/reload and legacy rescue",flush=True)
