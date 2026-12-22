"""Verify actual native final-pass film grain and user toggle in WebGL."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_GRAIN_SHOTS","/tmp/dawn104-grain-shots"));shots.mkdir(exist_ok=True)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1100,"height":760})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:1000]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.quality","medium");localStorage.setItem("ds.shadows","true");
 window.grainProof={draw:0,intensity:0,seeds:[],failed:[]};
 for(const ctor of [WebGLRenderingContext,WebGL2RenderingContext]){
   const proto=ctor.prototype,source=proto.shaderSource,compile=proto.compileShader,link=proto.linkProgram,use=proto.useProgram;
   const sources=new WeakMap(),programs=new WeakSet(),active=new WeakMap(),uniforms=new WeakMap();
   proto.shaderSource=function(sh,s){sources.set(sh,s);return source.call(this,sh,s)};
   proto.compileShader=function(sh){const r=compile.call(this,sh);if((sources.get(sh)||"").includes("float grainAmount")&&!this.getShaderParameter(sh,this.COMPILE_STATUS))grainProof.failed.push(this.getShaderInfoLog(sh));return r};
   proto.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>sources.get(sh)||"").join("\n");const r=link.call(this,pr);
     if(s.includes("float grainAmount")&&s.includes("animatedSeed")&&this.getProgramParameter(pr,this.LINK_STATUS))programs.add(pr);return r;};
   proto.useProgram=function(pr){active.set(this,programs.has(pr));return use.call(this,pr)};
   const loc=proto.getUniformLocation,u=proto.uniform1f;
   proto.getUniformLocation=function(pr,n){const r=loc.call(this,pr,n);if(r&&programs.has(pr))uniforms.set(r,n);return r};
   proto.uniform1f=function(location,v){const n=uniforms.get(location);if(n==="intensity")grainProof.intensity=Math.max(grainProof.intensity,v);if(n==="animatedSeed"&&grainProof.seeds.length<40)grainProof.seeds.push(v);return u.call(this,location,v)};
   for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=proto[name];if(!f)continue;
     proto[name]=function(...args){if(active.get(this))grainProof.draw++;return f.apply(this,args)}}
 }
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 p.wait_for_selector("#hud")
 p.wait_for_function("grainProof.draw>3&&grainProof.intensity>0")
 assert p.locator("#game").get_attribute("data-renderer")=="webgl"
 proof=p.evaluate("grainProof")
 assert not proof["failed"] and len(set(proof["seeds"]))>1,proof
 p.screenshot(path=shots/"grain-on.png")
 print("GRAIN ON",proof,flush=True)
 p.keyboard.press("Escape");p.locator("#settings").click()
 p.get_by_role("button",name="Плёночное зерно · вкл",exact=True).click()
 assert p.evaluate("localStorage.getItem('ds.grain')")== "false"
 p.get_by_role("button",name="Назад",exact=True).click()
 p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
 p.wait_for_timeout(1200)
 before=p.evaluate("grainProof.draw")
 p.wait_for_timeout(900)
 assert p.evaluate("grainProof.draw")==before
 p.screenshot(path=shots/"grain-off.png")
 print("GRAIN OFF",before,"draw count unchanged",flush=True)
 assert not errors,errors
 b.close()
