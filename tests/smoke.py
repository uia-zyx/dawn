"""Run after npm run build with Python Playwright and Chromium."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "dist/index.html"
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=html,content_type="text/html"))
    page.goto("http://localhost/")
    page.click("#start")
    page.click("dialog button")
    run = page.evaluate
    key = page.keyboard.press
    assert run("state==='playing' && chunks.size===9")
    key("e")
    assert run("player.car===cars[0]")
    key("w")
    run("damageObject(chunks.get('0,0').objects[0],1000)")
    key("Escape")
    assert run("state==='paused'")
    page.reload()
    page.click("#start")
    assert run("player.car===cars[0] && destroyed.size && !chunks.get('0,0').objects.some(o=>destroyed.has(o.id))")
    key("e")
    key("p")
    key("2")
    assert run("!player.car && currentWeapon===1 && weatherIndex===1")
    run("Object.assign(player,{x:4,z:4});zombies=[]")
    page.keyboard.down("w")
    page.wait_for_function("player.z<-4.2",timeout=30000)
    page.keyboard.up("w")
    key("q")
    page.click("dialog button:first-child")
    assert run("choices[0] && goal()===route[1]")
    # Travel instantly between radios to exercise the dialogue graph in isolation.
    run("""() => {
        while(choices.length<13){
            const g=goal();
            player.x=g.x; player.z=g.z; updateWorld();
            if(obstacleAt(g.x,g.z,.38))throw Error(g.title);
            contact();
            document.querySelector('dialog button').click();
        }
        player.x=goal().x; player.z=goal().z;updateWorld();
        contact();
    }""")
    assert "Новый рассвет" in page.inner_text("#actions")
    assert "Последний поезд" in page.inner_text("#actions")
    page.get_by_text("Новый рассвет",exact=True).click()
    page.click("dialog button")
    assert run("goal()===null && ending==='Новый рассвет'")
    run("choices.fill(false);ending='';contact()")
    for title in ["Тишина","Наследие","Один среди мёртвых"]:
        assert title in page.inner_text("#actions")
    key("Escape")
    page.reload()
    page.click("#free")
    assert run("survival && !goal()")
    assert not errors, errors
    print("PASS: offline launch, car, destruction, reload, walking, weather, weapons, radio route, ending options, survival")
    browser.close()
