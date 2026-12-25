from field_fixture import solve_final, solve_radio
from episode_fixture import start_at_bus
"""Offline production bundle test. Run after npm run build."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright

html = Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1] / "dist/index.html"))
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":960,"height":540})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:180]) if m.type=='error' else None)
    page.route("http://localhost/", lambda r: r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture")}""")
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
    start_at_bus(page,"winter",load)
    door_start=read()  # isolated legacy fixture before any combat/archived enemies

    page.mouse.click(520,235)
    page.wait_for_function("document.querySelector('#ammo').innerText.startsWith('11 /')")
    key("m")
    page.wait_for_selector(".atlas")
    page.get_by_text("Город",exact=True).click()
    page.mouse.wheel(0,-120)
    page.get_by_text("Я",exact=True).click()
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
    page.locator(".inventory-dialog [data-item=med] .item-art").wait_for()
    assert page.locator(".inventory-dialog .bag-group").count()==4
    assert page.locator(".inventory-dialog [role=meter]").count()==4
    assert page.locator(".inventory-dialog .bag-hero svg").count()==1
    if os.environ.get("DAWN_INVENTORY_SHOT"):
        page.screenshot(path=os.environ["DAWN_INVENTORY_SHOT"])
    key("Escape")
    page.wait_for_selector('#modal',state='hidden')
    key("Escape")
    s=read()
    assert s['player']['car']==-1 and s['currentWeapon']==1 and s['weatherIndex']==1
    fuel_car=s['cars'][0]
    key("Escape")
    key("t")
    page.wait_for_function("document.querySelector('#message').innerText.includes('Слито')")
    drained=read()
    assert drained["fuelStock"]>0 and drained["cars"][0]["fuel"]<fuel_car["fuel"]
    print("PASS siphoning liters from a parked vehicle")
    key("y")
    page.wait_for_function("document.querySelector('#message').innerText.includes('Залито')")
    filled=read()
    assert filled["cars"][0]["fuel"]>drained["cars"][0]["fuel"]
    in_car=__import__("copy").deepcopy(filled)
    in_car["player"].update(x=filled["cars"][0]["x"],z=filled["cars"][0]["z"],car=0)
    in_car["cars"][0].update(fuel=70,speed=0,vx=0,vz=0)
    in_car["supplies"]["fuel"]=0
    in_car["fuelStock"]=8
    load(in_car)
    key("y")
    page.wait_for_function("document.querySelector('#message').innerText.includes('Залито')")
    assert read()["cars"][0]["fuel"]>70 and read()["fuelStock"]<.1
    print("PASS refuel from a supply while standing and while seated")
    load(s)
    page.wait_for_function("document.querySelector('#worldInfo').innerText.includes('ДОЖДЬ')")
    lure = __import__("copy").deepcopy(s)
    lure["supplies"]["parts"] = 2
    # Waypoint 1 is the actual generated garage (kind 4, radius 6 m),
    # not an offset from the old prologue spawn or the bus stop. Aim
    # north through its south wall, then south into the open approach.
    facade = lure["waypoints"][1]
    lure["player"].update(x=facade["x"]+2.4,z=facade["z"]+7.1,car=-1)
    lure.pop("lure",None)
    lure["floor"], lure["lift"] = 1, 0
    lure["cars"], lure["people"] = [], []
    lure["openDoors"] = []
    lure["weatherIndex"]=0
    lure["dayTime"]=13.6
    lure["zombies"]=[]
    load(lure)
    page.mouse.move(480, 130)  # north: into the wall
    key("x")
    page.wait_for_function("document.querySelector('#message').innerText.includes('мешает препятствие')")
    key("Escape")  # force an actual state snapshot, not the pre-throw fixture
    assert read()["supplies"]["parts"] == 2
    key("Escape")
    page.mouse.move(480, 420)  # south: away from the wall
    key("x")
    page.wait_for_function("document.querySelector('#message').innerText.includes('Приманка включена')")
    assert read()["supplies"]["parts"] == 1
    key("x")
    page.wait_for_function("document.querySelector('#message').innerText.includes('уже работает')")
    key("Escape")
    assert read()["supplies"]["parts"] == 1
    key("Escape")
    if os.environ.get("DAWN_PLAY_SHOT"):
        page.screenshot(path=os.environ["DAWN_PLAY_SHOT"])
    print("PASS weather restoration; wall blocks lure, clear aim consumes one part, duplicate costs nothing")
    # The field marker exposes its world coordinates as part of the HUD.
    # Position the fixture by that marker and press the real Q action.
    s['zombies']=[]
    load(s)
    marker=page.locator("#wave")
    s["player"].update(x=float(marker.get_attribute("data-world-x")),z=float(marker.get_attribute("data-world-z")))
    load(s)
    key("q")
    page.get_by_role("button",name="Отметить находку",exact=True).click()
    s=read()
    assert "field:trace:legacy:0" in s["collected"]
    s["player"].update(s["waypoints"][0])
    load(s)
    key("q")
    solve_radio(page,try_bad=True)
    assert "field:solved:legacy:0" in read()["collected"]
    page.get_by_text("Поговорить",exact=False).click()
    page.get_by_text("Вернуться к выбору").click()
    select()
    assert read()['choices']==[True]
    print('PASS driving, fuel, save, weather, weapons, backpack, first objective')
    s=read()
    from copy import deepcopy
    ally=deepcopy(s)
    p=ally["player"]
    ally["currentWeapon"]=0
    ally["zombies"]=[]
    # The independent daytime routine moves the NPC before the shot.
    # Use their night rest period and a local post for a fixed, clear ray.
    ally["dayTime"]=2
    ally["people"][0].update(x=p["x"],z=p["z"]-2,follow=False,hostile=False,hp=100,cooldown=0,
                             station={"x":p["x"],"z":p["z"]-2,"floor":1})
    load(ally)
    key("e")
    page.get_by_text("За мной",exact=True).click()
    assert read()["people"][0]["follow"]
    page.mouse.click(480,150)
    page.wait_for_function("document.querySelector('#message').innerText.includes('ответный')")
    key("Escape")
    fight=read()
    assert fight["people"][0]["hostile"] and fight["people"][0]["hp"]<100 and fight["people"][0]["cooldown"]>0
    load(fight)
    key("e")
    page.get_by_text("Предложить мир",exact=False).click()
    assert not read()["people"][0]["hostile"]
    ally=read()
    guard=ally["people"][0]
    guard.update(id=5,cooldown=0,hp=100,x=p["x"],z=p["z"]-2,
                 station={"x":p["x"],"z":p["z"]-2,"floor":1})
    ally["people"]=[guard,{**guard,"id":0,"x":guard["x"]+50}]
    ally["zombies"]=[dict(x=p["x"],z=p["z"]-4,angle=0,hp=15,step=0,type="normal",flash=0,speed=0,radius=.4,attack=5,kx=0,kz=0,dead=False)]
    load(ally)
    # Wait for a simulated response rather than one wall-clock sleep.
    for _ in range(10):
        page.wait_for_timeout(450)
        key("Escape")
        defended=read()
        if defended["zombies"][0]["hp"]==0:
            break
        key("Escape")
    else:
        raise AssertionError(("guard did not defend",defended["zombies"][0],defended["people"][:2]))
    assert defended["zombies"][0]["hp"]==0 and defended["kills"]==ally["kills"]
    # The guard starts at cooldown zero. On slow software renderers the
    # cooldown may expire before Escape; subtract the simulated decay.
    shooter=next(person for person in defended["people"] if person["id"]==5)
    assert shooter["cooldown"]+defended["elapsed"]-ally["elapsed"]>.5
    print("PASS opt-in guide, hostility, return fire, truce and independent guard defence")
    door_fixture=deepcopy(door_start)
    door_fixture['player'].update(x=door_fixture['waypoints'][1]['x'],z=door_fixture['waypoints'][1]['z']+7.1,
                                  stamina=100,car=-1,invincible=100)
    door_fixture['people'],door_fixture['zombies'],door_fixture['cars']=[],[],[]
    door_fixture['restingPacked'],door_fixture['resting']=[],[]
    door_fixture['elapsed'],door_fixture['dayTime']=0,12.5
    # Isolate a cleared density zone as in normal post-combat gameplay.
    door_fixture.setdefault('generated',[]).append('pressure:%d:%d' % (int(door_fixture['player']['x']//56),int(door_fixture['player']['z']//56)))
    door_fixture['floor'],door_fixture['lift']=1,0
    door_fixture['openDoors']=[]
    load(door_fixture)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ДВЕРЬ')")
    key("e")
    key("Escape")
    opened=read()
    assert len(opened['openDoors'])==1
    door_id=opened['openDoors'][0]
    load(opened)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ДВЕРЬ')")
    # The stamina bar is transient and can recover before a software-rendered
    # UI samples it. Check real saved door damage and then destruction; reload
    # between hits to clear the attack cooldown as the player would after a save.
    key('v')
    page.wait_for_function("document.querySelector('#message').innerText.includes('Дверь повреждена')")
    key('Escape')
    damaged=read()
    assert 0<dict(damaged['damage']).get(door_id,0)<65, (door_id,damaged['damage'],damaged['player'])
    load(damaged)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ДВЕРЬ')")
    key('v')
    page.wait_for_function("document.querySelector('#message').innerText.includes('Дверь разрушена')")
    key('Escape')
    assert door_id in read()['destroyed'] and door_id not in read()['openDoors']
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
    fixture=deepcopy(s)
    fixture["seed"]=original
    site=fixture["waypoints"][2]
    fixture["player"].update(x=site["x"]-2.8,z=site["z"]+4.4)
    load(fixture)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ЛЕСТНИЦА')")
    page.keyboard.down("w")
    page.wait_for_function("document.querySelector('#worldInfo').innerText.includes('Этаж 2')")
    page.keyboard.up("w")
    key("Escape")
    assert read()["floor"]==2
    upstairs=read()
    assert upstairs["lift"]==0
    key("Escape")
    if os.environ.get("DAWN_STAIRS_SHOT"):
        page.screenshot(path=os.environ["DAWN_STAIRS_SHOT"])
    page.keyboard.down("s")
    page.wait_for_function("!document.querySelector('#worldInfo').innerText.includes('Этаж')")
    page.keyboard.up("s")
    key("Escape")
    assert read()["floor"]==1
    upstairs["player"].update(x=site["x"]+2,z=site["z"]+1.6)
    sheltered=deepcopy(upstairs)
    sheltered["vitals"].update(temp=34,rest=40)
    load(sheltered)
    page.wait_for_function("document.querySelector('#worldInfo').innerText.includes('ПОД КРЫШЕЙ')")
    key("i")
    page.get_by_text("Передохнуть под крышей",exact=False).click()
    assert read()["vitals"]["rest"] > 69
    assert read()["vitals"]["temp"] >= 36.7
    print("PASS indoor shelter and rest")
    load(upstairs)
    if os.environ.get("DAWN_INTERIOR_SHOT"):
        page.wait_for_timeout(600)
        page.screenshot(path=os.environ["DAWN_INTERIOR_SHOT"])
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ЯЩИК')")
    key("e")
    page.locator(".loot-dialog #actions button .item-art").first.wait_for()
    select()
    page.locator(".pickup-toast li[data-item] .item-art").first.wait_for(timeout=5000)
    taken=read()
    assert len(taken["collected"])==len(upstairs["collected"])+1
    load(taken)
    key("e")
    page.get_by_text("Забрать всё").click()
    load(read())
    key("e")
    page.get_by_text("Здесь пусто.").wait_for()
    print("PASS stairs, individual crate contents and reload")
    fixture["floor"]=1
    fixture["player"].update(x=fixture["waypoints"][0]["x"],z=fixture["waypoints"][0]["z"]+11)
    infected=dict(x=fixture["player"]["x"],z=fixture["player"]["z"]-1.6,angle=0,hp=10,step=0,type="normal",flash=0,speed=0,radius=.4,attack=5,kx=0,kz=0,dead=False)
    fixture["zombies"]=[infected]
    load(fixture)
    key("v")
    key("Escape")
    assert read()["zombies"][0]["fallenAt"]>=0
    load(read())
    key("Escape")
    assert read()["zombies"][0]["hp"]==0
    print("PASS fallen infected persist on reload")
    fixture["zombies"]=[]
    fixture["player"].update(hp=1)
    fixture["elapsed"]=2.96
    fixture["vitals"]["bleeding"]=True
    load(fixture)
    page.get_by_text("Вы погибли",exact=True).wait_for()
    page.get_by_role("button",name="С начала · "+original,exact=True).click()
    if page.get_by_role("button",name="Начать заново",exact=True).count():
        page.get_by_role("button",name="Начать заново",exact=True).click()
    page.wait_for_function("document.querySelector('#wave')?.innerText.includes('У подъезда')")
    reset=read()
    assert reset["seed"]==original and reset["choices"]==[] and reset["player"]["hp"]==100
    assert reset["episode"]["step"]==0 and not reset["zombies"]
    print("PASS peaceful episode restart with same seed")
    s["seed"]=original
    for yes, names in [(True,['Новый рассвет','Последний поезд']), (False,['Наследие','Один среди мёртвых'])]:
        s['choices']=[yes]*13
        s['journey']['choices']=[yes]*len(s['expeditionWaypoints'])
        s['player'].update(s['expeditionWaypoints'][-1][-1])
        load(s)
        key("q")
        solve_final(page)
        for name in ['Тишина']+names:
            page.get_by_text(name,exact=True).wait_for()
        page.get_by_text(names[0],exact=True).click()
        assert read()['ending']==names[0]
        page.wait_for_selector("#film")
        key("Enter")
        page.get_by_role("heading",name=names[0]).wait_for()
        key("Escape")
    s['collected']+=["tape:1:0","tape:2:0","tape:3:0"]
    load(s)
    key("q")
    solve_final(page)
    page.get_by_text("Бумажные звёзды",exact=True).click()
    assert read()["ending"]=="Бумажные звёзды"
    page.reload()
    page.click("#free")
    page.fill("#modal input","test-seed")
    select()
    page.wait_for_function("document.querySelector('#wave').innerText==='ВЫЖИВАНИЕ'")
    assert not errors, errors
    print("PASS six ending options and survival")
    browser.close()
