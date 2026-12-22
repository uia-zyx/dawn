"""Verify preset persisted through a reload and the game version label."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
html=Path(__file__).resolve().parents[1]/"dist/index.html"
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":750})
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
 p.goto("http://localhost/")
 p.get_by_text("ALPHA　/　0.10.2",exact=True).wait_for()
 p.locator("#settings").click()
 p.get_by_role("button",name="Качество · Авто",exact=True).click()
 p.get_by_role("button",name="Среднее",exact=True).click()
 p.get_by_role("button",name="Перезапустить игру",exact=True).click()
 p.wait_for_selector("#settings")
 assert p.evaluate("localStorage.getItem('ds.quality')")=="medium"
 p.locator("#settings").click()
 p.get_by_role("button",name="Качество · Среднее",exact=True).click()
 assert "Активное качество: Среднее" in p.locator("#modal").inner_text()
 p.get_by_role("button",name="Назад",exact=True).click()
 p.get_by_role("button",name="Диагностика FPS",exact=True).click()
 assert "Внутреннее разрешение" in p.locator("#modal").inner_text()
 assert not errors,errors
 print("PASS quality preset persisted, startup active quality and diagnostics UI")
 b.close()
