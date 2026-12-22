"""Regression: old saves with the player's burning dacha car must not stall."""
from pathlib import Path
from copy import deepcopy
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
html=Path(os.environ.get("DAWN_TEST_HTML",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1000,"height":700})
    page.set_default_timeout(50000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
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
    legacy=raw_save(page)
    legacy["episode"]["step"]=1
    legacy["player"].update(legacy["episodeWaypoints"][1],car=-1)
    load(legacy)
    page.keyboard.press("Escape")
    parked=raw_save(page)
    car=next(c for c in parked["cars"] if c.get("episodeRole")=="dacha")
    wreck=deepcopy(parked)
    wreckcar=next(c for c in wreck["cars"] if c.get("episodeRole")=="dacha")
    wreckcar.update(hp=0,fire=12,wreckKind="burned",exploded=True)
    wreck["player"].update(x=car["x"]+2.6,z=car["z"],car=-1)
    load(wreck)
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=55000)
    assert raw_save(page)["episode"]["step"]==2
    assert "автомобильную аварию" in page.locator("#film p").inner_text()
    print("PASS burning dacha wreck with protagonist outside leads to medical camp")
    # Already extinguished burned wreck (saved in the same softlock).
    dry=deepcopy(wreck)
    next(c for c in dry["cars"] if c.get("episodeRole")=="dacha")["fire"]=0
    load(dry)
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=55000)
    assert raw_save(page)["episode"]["step"]==2
    print("PASS extinguished legacy wreck recovers")
    # Prior saves could have a blackened hull but positive health.
    partial=deepcopy(dry)
    next(c for c in partial["cars"] if c.get("episodeRole")=="dacha").update(hp=75,exploded=False,fire=0)
    load(partial)
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=55000)
    assert raw_save(page)["episode"]["step"]==2
    print("PASS blackened hull with positive remaining HP recovers")
    # A distant burned dacha car cannot instantly teleport the player.
    remote=deepcopy(wreck)
    remote["player"]["x"]+=45
    load(remote)
    page.wait_for_timeout(1200)
    assert not page.locator("#film").count()
    page.keyboard.press("Escape")
    assert raw_save(page)["episode"]["step"]==1
    print("PASS distant wreck does not trigger coma remotely")
    page.keyboard.press("Escape")
    page.keyboard.press("j")
    page.get_by_text("Продолжить сюжет после аварии",exact=True).click()
    page.get_by_text("Подтвердить пропуск поездки",exact=True).click()
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=55000)
    assert raw_save(page)["episode"]["step"]==2
    print("PASS confirmed journal fallback works even far from the wreck")
    # Fire on other ordinary city vehicles is not an excuse to skip the story.
    ordinary=deepcopy(parked)
    other=deepcopy(car)
    other.pop("episodeRole")
    other.update(hp=80,fire=8,x=car["x"]+3.1,color=0x123456)
    ordinary["cars"].append(other)
    load(ordinary)
    # Wait for measured simulation time; software WebGL may show HUD before
    # its first frame is ready. Escape pauses and writes a real game save.
    for attempt in range(12):
        page.wait_for_timeout(750)
        assert not page.locator("#film").count()
        page.keyboard.press("Escape")
        ss=raw_save(page)
        damaged=next(c for c in ss["cars"] if c["color"]==0x123456)
        assert ss["episode"]["step"]==1
        if ss["elapsed"]-ordinary["elapsed"]>=.35: break
        page.keyboard.press("Escape")
    assert ss["elapsed"]-ordinary["elapsed"]>=.35 and damaged["hp"]<80, (
        ss["episode"], damaged,ss["elapsed"],ordinary["elapsed"],ss["player"])
    print("PASS unrelated fire damages vehicle, does not jump story")
    assert not errors,errors
    browser.close()
