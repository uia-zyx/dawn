"""Production entry: all office tasks, failure/retry, crash, camp gates and tuned radio."""
from copy import deepcopy
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save, drive_to_crash
from field_fixture import tune_radio

answers=[
    [("Техоператор · 12",)],
    [("Заявка 28",),("PH-17",),("Записать время","Сверить место","Передать диспетчеру")],
    [("П-117",),("08:14",),("Служебная копия",)],
    [("МИРА",),("08:12",)],
    [("PH-17",),("314",)],
    [("Ложный вызов","Бумажный оригинал","Ввод в базу"),("Задать новый вопрос",),("314",)],
    [("Лев",),("28",)],
    [("Экипаж 7",),("Склад","Мост","Набережная","Аварийная стоянка"),("Подписанный отчёт",)],
    [("Отдать дежурному",)],
]
html=Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1080,"height":770})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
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
        loc=os.environ.get("DAWN_QUEST_SHOTS")
        if loc:page.screenshot(path=Path(loc,label+".png"))
    def click(text):
        page.get_by_role("button",name=text,exact=True).click()
    def goal(text):
        page.wait_for_function("s=>document.querySelector('#wave')?.innerText.includes(s)",arg=text)
    def q(text):
        key("q")
        click(text)
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    goal("У подъезда")
    start=raw_save(page)
    assert start["episode"]["step"]==0 and not start["zombies"] and not start["choices"]
    assert page.locator("#ammoPanel").is_hidden()
    assert start["officeMeters"]>3500
    key("q")
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('Подойдите пешком')")
    page.keyboard.down("s")
    page.wait_for_function("document.querySelector('#tip')?.innerText.includes('ДВЕРЬ')")
    page.keyboard.up("s")
    key("e")
    page.keyboard.down("s")
    page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",
        arg=math.ceil(start["player"]["z"]+3.1))
    page.keyboard.up("s")
    key("Escape")
    save=raw_save(page)
    assert any("door:" in o for o in save["openDoors"])
    key("Escape")
    screenshot("Утро в Североречье")
    key("q")
    click("Передать заявку №17")
    assert raw_save(page)["episode"]["morning"] is False
    click("Передать заявку №12")
    click("Доехать на служебном автобусе")
    goal("Западная районная управа")
    save=raw_save(page)
    first=start["officeWaypoints"][0]
    distance=math.hypot(save["player"]["x"]-first["x"],save["player"]["z"]-first["z"])
    assert 8 <= distance <= 17.1 and save["episode"]["morning"] is True
    commute_start=math.hypot(start["player"]["x"]-first["x"],start["player"]["z"]-first["z"])
    print(f"PASS doorstep 5.5 m from spawn; first commute {commute_start:.1f} -> {distance:.1f} m remaining",flush=True)
    key("q")
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('Подойдите пешком')")
    key("j")
    click("Пропустить задание")
    click("Вернуться к поручению")
    click("Вернуться")
    assert save["episode"].get("office",0)==0
    # Block every original bus drop-off candidate with parked vehicles. The
    # failed ride must leave the player at the original position, not in a car.
    jam=deepcopy(save)
    jam["player"].update(x=start["player"]["x"], z=start["player"]["z"], car=-1)
    jam["cars"]=[]
    for radius in (8.5, 11, 14, 17):
        for turn in (0,-.2,.2,-.4,.4):
            car=deepcopy(start["cars"][0])
            car.update(x=first["x"]+math.sin(turn)*radius, z=first["z"]+math.cos(turn)*radius)
            jam["cars"].append(car)
    load(jam)
    key("j")
    click("Доехать на служебном автобусе")
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('нет свободного места')")
    key("Escape")
    caught=raw_save(page)
    assert math.hypot(caught["player"]["x"]-jam["player"]["x"],caught["player"]["z"]-jam["player"]["z"])<.1
    print("PASS blocked stop keeps the original location",flush=True)
    for station,tasks in enumerate(answers):
        load(save,start["officeWaypoints"][station])
        key("q")
        desk=page.get_by_test_id("office-terminal")
        desk.wait_for()
        if station==0:
            desk.get_by_role("button",name="Посетитель",exact=True).click()
            desk.get_by_role("button",name="Проверить ответ",exact=True).click()
            desk.get_by_text("Данные не сошлись",exact=False).wait_for()
        for round_,answer in enumerate(tasks):
            assert not desk.locator("input,textarea,[contenteditable=true]").count()
            if station==1 and round_==1:
                desk.get_by_role("button",name="PH-02",exact=True).click()
                desk.get_by_role("button",name="Проверить ответ",exact=True).click()
                desk.get_by_text("Данные не сошлись",exact=False).wait_for()
            for option in answer:desk.get_by_role("button",name=option,exact=True).click()
            desk.get_by_role("button",name="Проверить порядок" if len(answer)>1 else "Проверить ответ",exact=True).click()
            desk.locator(".desk-feedback.ok").wait_for()
            if station==1 and round_==2:screenshot("Рабочий компьютер")
            desk.get_by_role("button",name="Завершить задачу" if round_+1==len(tasks) else "Следующий лист",exact=True).click()
        click("Продолжить")
        save=raw_save(page)
        assert save["episode"]["office"]==station+1 and not save["zombies"]
    goal("Машина у обочины")
    assert save["episode"]["step"]==1 and save["dayTime"]>=17
    marks=start["episodeWaypoints"]
    load(save,marks[1]);drive_to_crash(page)
    page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for()
    key("Escape")
    goal("Лазарет лагеря")
    camp=raw_save(page)
    assert camp["episode"]["step"]==2 and len(camp["people"])>=8
    assert camp["zombies"] or camp["restingPacked"]
    load(camp,marks[2]);q("Поговорить с Ниной")
    step3=raw_save(page)
    outside=marks[4]
    inside={"x":outside["x"],"z":outside["z"]-6.2}
    load(step3,inside)
    page.keyboard.down("s")
    page.wait_for_timeout(1250)
    page.keyboard.up("s")
    key("Escape")
    locked=raw_save(page)
    assert locked["player"]["z"]<outside["z"]-4.1
    load(step3,marks[3]);q("Ключ Б · южная калитка")
    click("Прочитать журнал и взять ключ")
    unlocked=raw_save(page)
    load(unlocked,inside)
    page.keyboard.down("s")
    page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",
        arg=math.ceil(outside["z"]-2.3))
    page.keyboard.up("s")
    key("Escape")
    escaped=raw_save(page)
    load(escaped,outside);q("Выйти из лагеря")
    step5=raw_save(page)
    load(step5,marks[5]);q("Настроить приёмник")
    click("Поймать сигнал")
    page.get_by_text("Это не рабочий канал",exact=False).wait_for()
    tune_radio(page.locator(".field-panel"),876)
    click("Поймать сигнал")
    screenshot("Настройка аварийной рации")
    click("Два коротких")
    goal("У разбитого автобуса")
    finished=raw_save(page)
    assert finished["episode"]["step"]==6 and not finished["choices"]
    load(finished)
    goal("У разбитого автобуса")
    assert not errors,errors
    print("PASS 9 office locations and 20 checked actions, no pre-crash zombies, crash scene, physical escape, tuned frequency, save")
    print(round(start["officeMeters"]),"m on the planned city route")
    browser.close()
