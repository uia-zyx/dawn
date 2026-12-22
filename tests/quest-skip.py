"""Offline production regression: confirmed skips, save/reload and guarded choices."""
from copy import deepcopy
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
with sync_playwright() as api:
    browser = api.chromium.launch(
        executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_page(offline=True, viewport={"width": 1080, "height": 740})
    page.set_default_timeout(30_000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=html, content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem('fixture')}""")

    def load(s, p=None):
        s = deepcopy(s)
        if p:
            s["player"].update(x=p["x"], z=p["z"], car=-1)
            s["floor"], s["lift"] = 1, 0
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
        page.wait_for_selector("#hud")

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def skipped(s, checkpoint):
        return "field:skipped:" + checkpoint in s["collected"]

    key = page.keyboard.press
    page.goto("http://localhost/")
    page.fill(".seed input", "dawn")
    page.click("#start")
    start = raw_save(page)
    key("q")
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('Подойдите пешком')")
    assert page.get_by_role("button", name="Пропустить задание").count() == 0
    key("j")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    click("Продолжить пешком")
    morning = raw_save(page)
    assert morning["episode"]["morning"] is True and morning["episode"].get("office", 0) == 0
    assert skipped(morning, "opening:morning-report") and not skipped(morning, "office:0")
    legacy = deepcopy(start)
    legacy["episode"].pop("morning")
    load(legacy, start["officeWaypoints"][0])
    key("q")
    click("Пропустить задание")
    click("Вернуться к поручению")
    assert raw_save(page)["episode"].get("office", 0) == 0
    assert not skipped(raw_save(page), "office:0")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    click("Продолжить")
    next_office = raw_save(page)
    assert next_office["episode"]["office"] == 1 and next_office["episode"]["step"] == 0
    assert skipped(next_office, "office:0")
    load(next_office)
    assert raw_save(page)["episode"]["office"] == 1
    key("j")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    click("Продолжить")
    assert raw_save(page)["episode"]["office"] == 2 and skipped(raw_save(page), "office:1")

    last_office = deepcopy(next_office)
    last_office["episode"].update(office=len(start["officeWaypoints"]) - 1, sheet=0)
    load(last_office, start["officeWaypoints"][-1])
    key("q")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    click("Продолжить")
    assert raw_save(page)["episode"]["step"] == 1 and not raw_save(page)["choices"]

    opening = deepcopy(start)
    opening["episode"]["step"] = 5
    load(opening, start["episodeWaypoints"][5])
    key("q")
    click("Настроить приёмник")
    click("Пропустить задание")
    key("Escape")
    assert page.get_by_role("slider", name="Частота").is_visible()
    assert not skipped(raw_save(page), "opening:emergency-radio")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    field = raw_save(page)
    assert field["episode"]["step"] == 6 and not field["choices"]
    assert skipped(field, "opening:emergency-radio")

    bus = field["waypoints"][0]
    load(field, bus)
    key("q")
    assert page.get_by_role("button", name="Пропустить задание").count() == 0
    trace = page.locator("#wave")
    load(field, {"x": float(trace.get_attribute("data-world-x")), "z": float(trace.get_attribute("data-world-z"))})
    key("q")
    click("Отметить находку")
    load(raw_save(page), bus)
    key("q")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    base = raw_save(page)
    assert skipped(base, "legacy:0") and "field:solved:legacy:0" not in base["collected"]
    assert not base["choices"]
    load(base)
    key("q")
    click("Перевязать водителя")
    assert raw_save(page)["choices"] == [True]

    road = deepcopy(base)
    road["choices"] = [True] * 13
    way = road["expeditionWaypoints"]
    load(road, way[0][0])
    key("q")
    click("Взять улику")
    checkpoint = raw_save(page)
    assert not checkpoint["journey"]["choices"] and checkpoint["journey"]["stage"] == 1
    load(checkpoint, way[0][-1])
    key("q")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    checkpoint = raw_save(page)
    assert skipped(checkpoint, "remote:0") and not checkpoint["journey"]["choices"]
    load(checkpoint)
    key("q")
    click("Снять копию знаков")
    click("Дальше по маршруту")
    assert raw_save(page)["journey"]["choices"] == [False]

    finale = deepcopy(checkpoint)
    finale["journey"].update(choices=[True] * len(way), stage=0)
    load(finale, way[-1][-1])
    key("q")
    click("Пропустить задание")
    click("Подтвердить пропуск")
    assert skipped(raw_save(page), "final:0")
    assert not raw_save(page)["ending"] and page.locator("#actions button").count() >= 2
    assert not errors, errors
    browser.close()
    print("PASS confirmed and cancelled skips, blocked remote skip, persisted office/field progress and explicit choices")
