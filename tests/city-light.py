"""Render the reported city street in the playable first chapter at two hours."""
from io import BytesIO
from pathlib import Path
import os
import shutil
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html")).read_bytes()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                               args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    save=raw_save(page)
    for name,x,z,hour in [("Город утром",-103,-77,8.9),("Город на закате",-103,-77,18.3)]:
        save["player"].update(x=x,z=z,hp=100,car=-1)
        save.update(dayTime=hour,weatherTime=999,front=0)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",save)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X -103')")
        page.wait_for_timeout(650)
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((450,270,830,660))
        assert max(ImageStat.Stat(pixels).stddev)>10
        # The BRDF and city infill change the rendered palette. Structural road
        # and sidewalk coverage is independently tested in street-surfaces.test.ts.
        clear_deck=Image.open(BytesIO(raw)).convert("RGB").crop((450,495,620,578))
        # Warm light now changes the actual road's color. Distinguish the old
        # artifact by local edge structure, not an absolute orange threshold.
        assert ImageStat.Stat(clear_deck).stddev[0] < 60

        if os.environ.get("DAWN_CITY_SHOTS"):
            (Path(os.environ["DAWN_CITY_SHOTS"])/(name+".png")).write_bytes(raw)
        print("PASS playable city",name,ImageStat.Stat(pixels).mean)
    assert not errors,errors
    browser.close()
