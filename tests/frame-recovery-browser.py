"""Regression: window resizes must not freeze a visible native scene or
postpone genuine blank-frame recovery. Actual production WebGL, controlled
readback fault injected only in the browser test."""
from pathlib import Path
import os, shutil
from playwright.sync_api import sync_playwright

bundle = Path(os.environ.get("DAWN_TEST_BUILD", Path(__file__).resolve().parents[1] / "dist/index.html"))
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":960,"height":600})
    page.set_default_timeout(100000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script('''localStorage.setItem("ds.shadows","false");
    localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");
    window.recoveryProof={blank:false,reads:0,resizeEvents:0};
    const gl=WebGL2RenderingContext.prototype,read=gl.readPixels;
    gl.readPixels=function(...args){const result=read.apply(this,args);
      if(args[2]===12&&args[3]===12&&args[6]?.length===576){recoveryProof.reads++;
        if(recoveryProof.blank)args[6].fill(0);}
      return result;};
    ''')
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    native="document.querySelector('#game')?.dataset.rendererStatus==='webgl'"
    page.wait_for_function(native)
    page.wait_for_selector("#hud")
    assert page.locator("#renderer-status").evaluate("e=>e.hidden")
    before=page.evaluate("recoveryProof.reads")
    page.keyboard.press("Escape")
    page.wait_for_selector("#menu")
    page.evaluate('''()=>{for(let i=0;i<20;i++){window.dispatchEvent(new Event('resize'));recoveryProof.resizeEvents++;}
      document.dispatchEvent(new Event('visibilitychange'));}''')
    assert page.locator("#renderer-status").evaluate("e=>e.hidden"), "pause resize armed blocking overlay"
    assert page.locator("#game").get_attribute("data-renderer-status")=="webgl"
    assert page.evaluate("recoveryProof.reads")==before, "paused loop should not draw"
    page.click("#start")
    page.wait_for_selector("#menu",state="detached")
    page.wait_for_function("n=>recoveryProof.reads>n",arg=before)
    page.wait_for_function(native)
    assert page.locator("#renderer-status").evaluate("e=>e.hidden")
    print("PASS paused resize/resume: native status stays ready and deferred probe runs",flush=True)
    # Reproduce the old never-ending grace window on repeated resize. It must
    # now reach fallback even while another resize event arrives every 250ms.
    page.evaluate('''()=>{recoveryProof.blank=true;
      window.recoveryResize=setInterval(()=>{window.dispatchEvent(new Event('resize'));recoveryProof.resizeEvents++;},250);
      window.dispatchEvent(new Event('resize'));}''')
    page.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='warming'")
    page.wait_for_function("document.querySelector('#game')?.dataset.renderer==='canvas'",timeout=35000)
    assert page.locator("#renderer-status").get_attribute("data-waiting")=="false"
    page.evaluate("()=>{clearInterval(recoveryResize);recoveryProof.blank=false;}")
    page.wait_for_function(native,timeout=35000)
    assert page.locator("#renderer-status").evaluate("e=>e.hidden")
    print("PASS repeated resize did not defer real fallback; WebGL restored",page.evaluate("recoveryProof"),flush=True)
    assert not errors,errors
    browser.close()
