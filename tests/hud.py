"""Offline HUD regression: play the built HTML on desktop and a touch viewport."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
import os
import re
import shutil

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
shots = os.environ.get("DAWN_HUD_SHOTS")

def screenshot(page, name):
    if shots:
        page.screenshot(path=Path(shots) / name)

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    for mobile, width, height in [(False, 1366, 768), (True, 390, 844)]:
        page = browser.new_page(offline=True, viewport={"width": width, "height": height},
                                has_touch=mobile, is_mobile=mobile)
        page.set_default_timeout(30_000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("http://localhost/", lambda r: r.fulfill(path=html, content_type="text/html"))
        page.add_init_script("""localStorage.setItem('ds.shadows','false');
            if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
            sessionStorage.removeItem('fixture')}""")
        page.goto("http://localhost/")
        if mobile:
            page.tap("#start")
        else:
            page.click("#start")
        page.wait_for_function("document.querySelector('#wave')?.innerText.includes('У подъезда')")
        clock = page.locator("#gameClock")
        initial = clock.inner_text().strip()
        assert re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", initial)
        assert clock.get_attribute("datetime") == initial
        info = page.locator("#worldInfo").inner_text()
        assert not re.search(r"\d\d:\d\d", info)
        assert "X " in info and "Z " in info, info
        assert page.locator("#health").is_visible() and page.locator("#stamina").is_visible()
        assert page.locator("#map").is_visible() and page.locator("#ammoPanel").is_hidden()
        page.wait_for_function("t=>document.querySelector('#gameClock').innerText.trim()!==t", arg=initial)
        boxes = {id: page.locator(f"#{id}").bounding_box() for id in ["stats", "score", "gameClock", "mapPanel", "controls"]}
        for r in boxes.values():
            assert 0 <= r["x"] <= width and 0 <= r["y"] <= height
            assert r["x"] + r["width"] <= width + 1 and r["y"] + r["height"] <= height + 1
        stats, score, clock_box, map_box = (boxes[id] for id in ("stats", "score", "gameClock", "mapPanel"))
        assert stats["x"]+stats["width"] <= map_box["x"]
        assert clock_box["y"]+clock_box["height"] <= map_box["y"]
        if mobile:
            assert score["y"] >= max(stats["y"] + stats["height"], map_box["y"] + map_box["height"])
        else:
            assert stats["x"]+stats["width"] <= score["x"]
            assert score["x"]+score["width"] <= map_box["x"]
        help = page.get_by_role("button", name="Управление")
        assert help.get_attribute("aria-expanded") == "false" and not page.locator("#hudHelp").count()
        if mobile:
            help.tap()
            assert page.locator("#hudHelp").is_visible()
            assert "WASD" in page.locator("#hudHelp").inner_text()
            help.tap()
        else:
            help.click()
            assert page.locator("#hudHelp").is_visible()
            help.click()
        assert help.get_attribute("aria-expanded") == "false" and not page.locator("#hudHelp").count()
        screenshot(page, "dawn-hud-mobile.png" if mobile else "dawn-hud-desktop.png")
        if not mobile:
            s = raw_save(page)
            s.pop("episode")
            car = s["cars"][0]
            car.update(x=-869, z=-1012, speed=0, vx=0, vz=0)
            s["cars"], s["people"], s["zombies"] = [car], [], []
            s["player"].update(x=car["x"], z=car["z"], car=0)
            page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
            page.reload()
            page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
            page.wait_for_selector("#carHealth")
            assert "км/ч" in page.locator("#ammo").inner_text()
            assert "Бак" in page.locator("#stats").inner_text()
            assert "ВЫЙТИ" in page.locator("#tip").inner_text()
            screenshot(page, "dawn-hud-driving.png")
        assert not errors, errors
        print("PASS", width, "clock, non-overlapping HUD, collapsed help and context stats")
        page.close()
    browser.close()
