"""Compile the actual Next PBR shaders through Babylon GLSLang/Tint and a
browser WebGPU device. Requires a native hardware adapter; the optional
DAWN_FORCE_SOFTWARE_GPU=1 is only for experimental software validation.
Initialization failure is not shader success.
"""
from pathlib import Path
from urllib.parse import urlparse
import os, mimetypes, shutil
from playwright.sync_api import sync_playwright

bundle = Path(os.environ.get("DAWN_NEXT_DIST", Path(__file__).resolve().parents[1] / "dist-next"))
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),
                                  args=["--enable-unsafe-webgpu","--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":640,"height":420})
    page.set_default_timeout(120000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: print(m.text[:4000],flush=True) if "Dawn Next: falling back" in m.text else errors.append(m.text[:4000]) if any(s in m.text for s in
            ("GPUValidationError","Error while parsing WGSL","Unable to compile effect","SHADER ERROR")) else None)
    def serve(r):
        path=urlparse(r.request.url).path.lstrip('/') or 'index.html'
        f=bundle/path
        if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
        r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
    page.route("http://localhost/**",serve)
    page.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");
    window.nativeProof={adapters:[],modules:[],errors:[],draws:0};
    const forceSoftware=__FORCE_SOFTWARE__;
    if(navigator.gpu){const original=GPU.prototype.requestAdapter;
      GPU.prototype.requestAdapter=async function(...args){const adapter=await original.apply(this,args);
        if(adapter){const i=adapter.info;nativeProof.adapters.push({architecture:i.architecture,fallback:i.isFallbackAdapter});
          // This is a validation fixture, not a way to force production emulation.
          if(forceSoftware)Object.defineProperty(adapter,'info',{value:{vendor:i.vendor,architecture:'test-validation-adapter',device:i.device,description:i.description,isFallbackAdapter:false},configurable:true});}
        return adapter;};
      const module=GPUDevice.prototype.createShaderModule;
      GPUDevice.prototype.createShaderModule=function(descriptor){const result=module.call(this,descriptor),code=descriptor.code||'';
        const kind=code.includes('dawnMistShore')?'fog':code.includes('dawnMineralMap')?'mineral':null;
        const row={fog:code.includes('dawnMistShore'),mineral:code.includes('dawnMineralMap'),normal:code.includes('dawnNormalHeightMap'),done:false};
        nativeProof.modules.push(row);
        result.getCompilationInfo().then(info=>{row.done=true;for(const m of info.messages)if(m.type==='error')nativeProof.errors.push({kind,line:m.lineNum,message:m.message});});
        return result;};
      for(const name of ['draw','drawIndexed']){const fn=GPURenderPassEncoder.prototype[name];GPURenderPassEncoder.prototype[name]=function(...args){nativeProof.draws++;return fn.apply(this,args);};}
    }
    '''.replace('__FORCE_SOFTWARE__','true' if os.environ.get('DAWN_FORCE_SOFTWARE_GPU')=='1' else 'false'))
    page.goto('http://localhost/?renderer=webgpu')
    page.wait_for_selector('#start')
    selected=page.locator('#game').get_attribute('data-backend-selection')
    assert selected=='webgpu',(selected,page.evaluate('nativeProof.adapters'),errors)
    page.fill('.seed input','dawn');page.click('#start')
    page.wait_for_function("nativeProof.modules.some(x=>x.fog&&x.mineral&&x.done)")
    print('COMPILED PBR',page.evaluate('nativeProof'),flush=True)
    page.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgpu'&&nativeProof.draws>0",timeout=120000)
    proof=page.evaluate('nativeProof')
    assert not proof['errors'] and not errors,(proof,errors)
    assert page.locator('#renderer-status').evaluate('e=>e.hidden')
    shot=os.environ.get('DAWN_NATIVE_SHOT')
    if shot:page.screenshot(path=shot)
    print('PASS native WebGPU PBR startup and real draw',proof,flush=True)
    browser.close()
