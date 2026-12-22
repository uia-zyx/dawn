"""Actual PBR draws during and after a cinematic. A temporary blank
readback models slow shader linking without altering game or production code."""
import os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
quality=os.environ.get("DAWN_TRANSITION_QUALITY","medium")
shots=Path(os.environ.get("DAWN_TRANSITION_SHOTS","/tmp/dawn107-transition-shots"))
shots.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2000]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","__QUALITY__");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.transitionProof={terrain:0,blocks:0,boundTerrain:false,boundBlocks:false,filmBlocks:0,blankFrames:0,simulateBlank:false,canvasVisits:0,atlas:0,warmingSeen:false,probes:0};
 let old;new MutationObserver(()=>{const a=document.querySelector('#game')?.dataset.renderer;if(a&&a!==old){old=a;if(a==="canvas")transitionProof.canvasVisits++;}if(transitionProof.blankFrames>0&&!document.querySelector("#film")&&document.querySelector("#game")?.dataset.rendererStatus==="warming"&&!document.querySelector("#renderer-status")?.hidden)transitionProof.warmingSeen=true;}).observe(document,{subtree:true,attributes:true,childList:true});
 const q=WebGL2RenderingContext.prototype,source=q.shaderSource,link=q.linkProgram,use=q.useProgram,upload=q.texImage3D,read=q.readPixels;
 const sources=new WeakMap(),programs=new WeakMap(),atlases=new WeakSet(),active=new WeakMap(),seen=new WeakSet();
 q.texImage3D=function(...a){const ret=upload.apply(this,a);
 if(a[0]===this.TEXTURE_2D_ARRAY&&a[3]===128&&a[4]===128&&a[5]===9&&a[9]?.length===128*128*9*4){
 const t=this.getParameter(this.TEXTURE_BINDING_2D_ARRAY);if(t){atlases.add(t);transitionProof.atlas++;}
 }return ret;};
 q.shaderSource=function(sh,s){sources.set(sh,s);return source.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>sources.get(sh)||"").join("\n");const r=link.call(this,pr);
 const kind=s.includes("DAWN_NORMAL_HEIGHT_TERRAIN")?"terrain":s.includes("DAWN_NORMAL_HEIGHT_BLOCKS")?"blocks":null;
 if(kind&&s.includes("normalDistributionFunction_TrowbridgeReitzGGX")){
 const loc=this.getUniformLocation(pr,"dawnNormalHeightMap");if(loc!==null)programs.set(pr,{kind,loc,pr});
 }return r};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return use.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;
 q[name]=function(...args){const a=active.get(this);if(a){
 transitionProof[a.kind]++;if(a.kind==="blocks"&&document.querySelector("#film"))transitionProof.filmBlocks++;
 if(!seen.has(a.pr)){const slot=this.getUniform(a.pr,a.loc),before=this.getParameter(this.ACTIVE_TEXTURE);
 this.activeTexture(this.TEXTURE0+slot);const bound=atlases.has(this.getParameter(this.TEXTURE_BINDING_2D_ARRAY));this.activeTexture(before);
 if(bound){seen.add(a.pr);if(a.kind==="terrain")transitionProof.boundTerrain=true;else transitionProof.boundBlocks=true;}
 }
 }return f.apply(this,args)};
 }
 q.readPixels=function(...a){const ret=read.apply(this,a);
 if(a[2]===12&&a[3]===12)transitionProof.probes++;
 if(transitionProof.simulateBlank&&!document.querySelector("#film")&&a[2]===12&&a[3]===12){
  a[6].fill(0);if(a[0]===Math.floor(this.drawingBufferWidth*.82)-6)transitionProof.blankFrames++;
  if(transitionProof.blankFrames>=4)transitionProof.simulateBlank=false;
 }return ret;};
 """.replace("__QUALITY__",quality))
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 s=raw_save(p);s["episode"]["step"]=1;s["player"].update(**s["episodeWaypoints"][1],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start");p.wait_for_selector("#hud")
 p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 p.keyboard.press("j");p.get_by_text("Продолжить сюжет после аварии",exact=True).click();p.get_by_text("Подтвердить пропуск поездки",exact=True).click()
 p.wait_for_selector("#film")
 p.wait_for_function("transitionProof.filmBlocks>0&&document.querySelector('#game').dataset.rendererStatus==='webgl'")
 p.evaluate("transitionProof.simulateBlank=true")
 p.keyboard.press("Escape");p.wait_for_selector("#film",state="detached")
 p.wait_for_function("transitionProof.blankFrames>=2")
 assert p.locator("#game").get_attribute("data-renderer")=="webgl"
 p.wait_for_function("transitionProof.blankFrames>=4&&document.querySelector('#game').dataset.rendererStatus==='webgl'")
 assert p.locator("#compatibility-canvas").is_hidden()
 a=p.evaluate("transitionProof")
 p.wait_for_function("a=>transitionProof.terrain>a.terrain&&transitionProof.blocks>a.blocks",arg=a)
 result=p.evaluate("transitionProof")
 assert result["atlas"]==1 and result["boundTerrain"] and result["boundBlocks"] and result["canvasVisits"]==0 and result["warmingSeen"],result
 assert raw_save(p)["episode"]["step"]==2
 assert "Ущелье Каменный Лог" in p.locator("#worldInfo").inner_text()
 assert p.locator("#renderer-status").is_hidden(),result
 p.screenshot(path=shots/("camp-after-film-"+quality+".png"))
 assert not errors,errors
 print("PASS genuine PBR film and camp frames with normal atlas, 4 temporary blank probes, no Canvas fallback",quality,result,flush=True)
 # Former steady-state probes ran every 5.2s (or 15s in the first
 # release candidate) and synchronized the GPU. Healthy frames should
 # now advance without any readback until an actual transition.
 before=p.evaluate("transitionProof.probes")
 p.wait_for_timeout(16000)
 assert p.evaluate("transitionProof.probes")==before,(before,p.evaluate("transitionProof"))
 assert not errors,errors
 print("PASS no synchronous framebuffer probes during 16 seconds of healthy 3D",flush=True)
 b.close()
