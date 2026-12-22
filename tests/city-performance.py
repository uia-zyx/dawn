"""WebGL regression and stationary city benchmark (Vite or standalone build)."""
from pathlib import Path
import json
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

base=os.environ.get("DAWN_DEV")
local=Path(os.environ.get("DAWN_TEST_HTML",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                               args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=not base,viewport={"width":1280,"height":920})
    page.set_default_timeout(60000)
    errors,requests=[],[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda e: errors.append(e.text[:140]) if
            "Unable to compile effect" in e.text or "SHADER ERROR" in e.text else None)
    page.on("request",lambda req: requests.append(req.url) if
            req.url.split("?")[0].endswith(".fx") else None)
    if not base:
        bundle=local.read_bytes()
        page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto(base or "http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    save=raw_save(page)
    save["player"].update(x=101,z=-76,hp=100,car=-1)
    save.update(dayTime=11.6,weatherTime=999,front=0)
    page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",save)
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X 101')")
    page.wait_for_timeout(2000)
    metrics=page.evaluate("""()=>new Promise(resolve=>{
      const durations=[];let first=performance.now(),p=first;
      function frame(t){
        if(t>p)durations.push(t-p);
        p=t;
        if(t-first<3400)return requestAnimationFrame(frame);
        durations.sort((a,b)=>a-b);
        resolve({renderer:document.querySelector('#game').dataset.renderer,ms:durations[Math.floor(durations.length/2)],
          p95:durations[Math.floor(durations.length*.95)],frames:durations.length, width:document.querySelector('#game').width});
      }
      requestAnimationFrame(frame);
    })""")
    print(json.dumps(metrics),flush=True)
    assert metrics["renderer"]=="webgl"
    assert not errors,errors[:5]
    assert not requests,requests[:5]
    browser.close()
