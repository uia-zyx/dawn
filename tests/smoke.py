"""Offline production bundle test. Run after npm run build."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "dist/index.html"
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":960,"height":540})
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:180]) if m.type=='error' else None)
    page.route("http://localhost/", lambda r: r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",sessionStorage.fixture);sessionStorage.removeItem("fixture")}""")
    page.goto("http://localhost/")
    page.evaluate("localStorage.setItem('ds.shadows','false')")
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
    page.click("#start")
    select()
    page.mouse.click(520,235)
    page.wait_for_function("document.querySelector('#ammo').innerText.startsWith('11 /')")
    key("m")
    page.wait_for_selector(".atlas")
    key("m")
    key("e")
    page.wait_for_selector('#carHealth')
    page.keyboard.down('w')
    page.wait_for_function("parseInt(document.querySelector('#ammo').innerText)>1")
    page.keyboard.up('w')
    key('Escape')
    assert read()['player']['car']==0 and read()['cars'][0]['fuel']<100
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector('#carHealth')
    key("e")
    key("p")
    key("2")
    key("i")
    page.get_by_text("Рюкзак",exact=True).wait_for()
    key("Escape")
    page.wait_for_selector('#modal',state='hidden')
    key("Escape")
    s=read()
    assert s['player']['car']==-1 and s['currentWeapon']==1 and s['weatherIndex']==1
    s['player'].update(x=s['waypoints'][0]['x'],z=s['waypoints'][0]['z']+11)
    s['zombies']=[]
    load(s)
    page.keyboard.down("w")
    page.wait_for_function("document.querySelector('#tip').innerText.includes('[Q]')")
    page.keyboard.up("w")
    key("q")
    select()
    assert read()['choices']==[True]
    print('PASS driving, fuel, save, weather, weapons, backpack, first objective')
    s=read()
    s['player'].update(x=s['waypoints'][1]['x'],z=s['waypoints'][1]['z']+7.1)
    load(s)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ДВЕРЬ')")
    key("e")
    key("Escape")
    assert len(read()['openDoors'])==1
    load(read())
    for i in range(2):
        key('v')
        page.wait_for_function("parseFloat(document.querySelector('#stamina').style.width)<96")
        page.wait_for_function("parseFloat(document.querySelector('#stamina').style.width)>=99")
    key('Escape')
    assert read()['destroyed']
    print('PASS doors and melee destruction')
    original=s["seed"]
    s["player"].update(x=0,z=-38)
    s["seed"]="dawn"
    s["supplies"].update(wood=3)
    load(s)
    key("i")
    for caption in ["Набрать речную воду","Рыбачить","Развести костёр","Вскипятить воду","Приготовить рыбу"]:
        page.locator("#actions button").filter(has_text=caption).click()
    assert read()["supplies"]["water"]==s["supplies"]["water"]+1
    assert read()["supplies"]["food"]==s["supplies"]["food"]+1
    assert read()["fires"]
    print("PASS fishing, fire, boiled water, cooking")
    s["seed"]=original
    for yes, names in [(True,['Новый рассвет','Последний поезд']), (False,['Наследие','Один среди мёртвых'])]:
        s['choices']=[yes]*13
        s['player'].update(s['waypoints'][-1])
        load(s)
        key("q")
        for name in ['Тишина']+names:
            page.get_by_text(name,exact=True).wait_for()
        page.get_by_text(names[0],exact=True).click()
        assert read()['ending']==names[0]
    page.reload()
    page.click("#free")
    page.fill("input","test-seed")
    select()
    page.wait_for_function("document.querySelector('#wave').innerText==='ВЫЖИВАНИЕ'")
    assert not errors, errors
    print("PASS five ending options and survival")
    browser.close()
