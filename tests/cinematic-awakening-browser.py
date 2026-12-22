"""Render the production ward/radio with a saved crash, pause and rewind.
Proofs are actual Babylon scenes rather than a generated mockup.
"""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
proof=Path(os.environ.get("DAWN_AWAKENING_SHOTS","/tmp/dawn-awakening-shots"))
proof.mkdir(exist_ok=True,parents=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1200,"height":800})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 initial=raw_save(p);initial["episode"]["step"]=1
 initial["player"].update(initial["episodeWaypoints"][1],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",initial);p.reload();p.click("#start");p.wait_for_selector("#hud")
 p.keyboard.press("Escape");parked=raw_save(p)
 car=next(c for c in parked["cars"] if c.get("episodeRole")=="dacha")
 car.update(wreckKind="burned",hp=62,fire=0)
 parked["player"].update(x=car["x"]+2.6,z=car["z"],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",parked);p.reload();p.click("#start")
 p.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for()
 progress="Number(document.querySelector('#film')?.style.getPropertyValue('--film-progress')||0)"
 p.wait_for_function(progress+">.08")
 p.screenshot(path=proof/"ward-rising.png")
 p.wait_for_function(progress+">.61")
 p.get_by_role("button",name="Пауза",exact=True).click()
 start=p.evaluate(progress);p.wait_for_timeout(700);assert p.evaluate(progress)==start
 assert p.get_by_role("button",name="Продолжить",exact=True).get_attribute("aria-pressed")=="true"
 assert p.locator("#game").get_attribute("data-renderer")=="webgl"
 p.screenshot(path=proof/"ward-awakened.png")
 p.keyboard.press("ArrowRight")
 p.get_by_role("heading",name="87,6 МГц",exact=False).wait_for()
 p.get_by_role("button",name="Продолжить",exact=True).click()
 p.wait_for_function(progress+">.46")
 p.screenshot(path=proof/"radio-tuned.png")
 p.keyboard.press("p")
 p.get_by_role("button",name="Продолжить",exact=True).wait_for()
 p.keyboard.press("ArrowLeft")
 p.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for()
 assert p.locator(".film-time").inner_text().casefold()=="пауза"
 assert p.evaluate(progress)<.01
 p.keyboard.press("Escape")
 p.wait_for_function("document.querySelector('#wave')?.innerText.includes('Лазарет лагеря')")
 assert not errors,errors
 print("PASS real WebGL ward lying then sitting, pause freezes progress, radio playback, rewind, skip to playable camp",flush=True)
 b.close()
