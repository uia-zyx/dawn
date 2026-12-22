"""Sample two world-time phases of the same playable WebGL street."""
from io import BytesIO
from pathlib import Path
import os
import shutil
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle = Path(os.environ.get("DAWN_TEST_BUILD", Path(__file__).resolve().parents[1] / "dist/index.html")).read_bytes()
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width": 1000, "height": 720})
    page.set_default_timeout(50000)
    errors, unexpected = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: unexpected.append(r.url) if r.url.endswith(".fx") else None)
    page.route("http://localhost/", lambda r: r.fulfill(body=bundle, content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input", "dawn")
    page.click("#start")
    save = raw_save(page)
    save["player"].update(x=-103,z=-77,hp=100,car=-1)
    crops = []
    for name, elapsed, hour in [("cloud-near", 0, 12.1), ("cloud-drift", 39, 12.1), ("sunset", 0, 18.3)]:
        save.update(elapsed=elapsed, dayTime=hour, weatherTime=999, weatherIndex=0, front=0)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", save)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
        page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X -103')")
        page.wait_for_timeout(900)
        assert page.locator("#game").get_attribute("data-renderer") == "webgl"
        raw = page.screenshot()
        pixels = Image.open(BytesIO(raw)).convert("RGB").crop((160,170,850,590))
        assert max(ImageStat.Stat(pixels).stddev) > 10
        crops.append(pixels)
        if os.environ.get("DAWN_CLOUD_SHOTS"):
            (Path(os.environ["DAWN_CLOUD_SHOTS"]) / (name + ".png")).write_bytes(raw)
    differences = ImageStat.Stat(ImageChops.difference(crops[0], crops[1])).mean
    assert min(differences) > 3, differences
    assert not errors and not unexpected, [errors, unexpected]
    browser.close()
    print("PASS world-space cloud drift and sunset on production WebGL", differences)
