"""Production entry point: actual collected supplies, rendered inventory and mobile layout."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
proof=Path(os.environ.get("DAWN_INVENTORY_SHOTS","/tmp/dawn-inventory-shots"))
proof.mkdir(exist_ok=True,parents=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":800})
 p.set_default_timeout(65000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 s=raw_save(p);s.pop("episode",None)
 stop=s["waypoints"][0]
 s["player"].update(x=stop["x"],z=stop["z"]+11,car=-1,hp=71,invincible=100)
 s["cars"]=[];s["people"]=[];s["zombies"]=[]
 s["vitals"].update(hunger=65,water=58,rest=75,bleeding=False,temp=36.8)
 s["supplies"].update(wood=4,bandages=3,fuel=1,parts=2,molotov=2)
 s["drops"]=[dict(x=s["player"]["x"],z=s["player"]["z"],life=120,type=t) for t in ["med","parts","ammo"]]
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_selector(".pickup-toast li[data-item=med]")
 assert p.locator(".pickup-toast li[data-item=parts]").count()==1
 assert p.locator(".pickup-toast li[data-item=ammo]").count()==1
 assert p.locator(".pickup-toast li[data-item=shotgunAmmo]").count()==1
 p.screenshot(path=proof/"pickup.png")
 p.keyboard.press("Escape");saved=raw_save(p)
 assert saved["player"]["meds"]==s["player"]["meds"]+1
 assert saved["supplies"]["parts"]==s["supplies"]["parts"]+1
 assert saved["weapons"][1][1]==s["weapons"][1][1]+30
 p.keyboard.press("Escape");p.keyboard.press("i")
 p.wait_for_selector(".inventory-dialog")
 assert p.locator(".bag-group").count()==4
 assert p.locator(".inventory-dialog .bag-hero svg").count()==1
 assert p.locator(".inventory-dialog [data-item=parts] .bag-count").inner_text()==str(saved["supplies"]["parts"])
 p.screenshot(path=proof/"backpack-desktop.png")
 p.get_by_role("button",name="Использовать аптечку",exact=True).click()
 healed=raw_save(p)
 assert healed["player"]["hp"]>saved["player"]["hp"]
 assert healed["player"]["meds"]==saved["player"]["meds"]-1
 p.set_viewport_size({"width":390,"height":760})
 p.wait_for_function("document.querySelector('.inventory-dialog')?.clientWidth<=innerWidth")
 assert p.locator(".inventory-dialog").evaluate("e=>e.scrollWidth<=e.clientWidth+2")
 p.screenshot(path=proof/"backpack-mobile.png")
 p.get_by_role("button",name="Закрыть окно").click()
 p.wait_for_selector("#modal",state="hidden")
 assert not errors,errors
 print("PASS actual pickup icons, resource counts, backpack desktop/mobile, medkit action and close")
 b.close()
