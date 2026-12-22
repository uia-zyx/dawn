from copy import deepcopy
from io import BytesIO
from pathlib import Path
import os
import shutil
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1200,"height":850})
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    base=raw_save(page)
    for name,x,z,key,color in [
        ("platform",-66.5,-70.85,"a",(62,102,108)),
        ("garden",-32.,34.5,"s",(79,104,57)),
        ("play",-216.,-116.25,"s",(115,89,116)),
        ("court",-182.,233.15,"s",(90,116,100)),
    ]:
        fixture=deepcopy(base)
        fixture["player"].update(x=x,z=z,car=-1,hp=100)
        fixture.update(cars=[],people=[],zombies=[],dayTime=13.0,weatherIndex=0,front=0,weatherTime=999)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#worldInfo")
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        page.wait_for_timeout(650)
        before=page.locator("#worldInfo").inner_text()
        assert "Североречье" in before
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((410,235,810,645))
        assert max(ImageStat.Stat(pixels).stddev)>10
        if os.environ.get("DAWN_CITY_AMENITY_SHOTS"):
            (Path(os.environ["DAWN_CITY_AMENITY_SHOTS"])/(name+".png")).write_bytes(raw)
        page.keyboard.down(key)
        page.wait_for_timeout(1550)
        page.keyboard.up(key)
        after=page.locator("#worldInfo").inner_text()
        assert after != before, (name,before,after)
        print("PASS",name,before.splitlines()[-1],">",after.splitlines()[-1],flush=True)
    assert not errors,errors
    browser.close()
