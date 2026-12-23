"""Actual Next/WebGL gameplay high preset: canopy fog, leaf microrelief, campfire.
Software-rendered proof of linked shader draws, not a physical GPU performance test."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image,ImageStat
import json,mimetypes,os,shutil

root=Path(os.environ.get("DAWN_VISUAL_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
shots=Path(os.environ.get("DAWN_VISUAL_SHOTS","/tmp/dawn-cinematic-webgl"));shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":800,"height":560});p.set_default_timeout(120000)
 errors=[];p.on("pageerror",lambda e:(errors.append(str(e)),print("PAGEERROR",str(e),flush=True)))
 p.on("console",lambda m:(errors.append(m.text[:3000]),print("CONSOLE",m.text[:1400],flush=True)) if m.type=="error" or "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else print("WARN",m.text[:1000],flush=True) if m.type=="warning" else None)
 def serve(r):
  path=urlparse(r.request.url).path
  path=path.removeprefix("/next/").lstrip("/") or "index.html"
  f=root/path
  if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
 p.route("http://localhost/**",serve)
 p.add_init_script(r'''
 localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","high");
 localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");
 
 window.visualProof={shaft:0,foliage:0,fire:0,water:0,failed:[]};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);
 const flags={shaft:s.includes("dawnShaftTint")&&s.includes("dawnMistCanopy"),foliage:s.includes("dawnPlantRoughness")&&s.includes("bladeLumaDX"),fire:s.includes("smokeLight"),water:s.includes("DAWN_WATER_DERIVATIVES")};
 // Tag source without synchronously waiting on parallel shader compilation.
 if(Object.values(flags).some(Boolean))programs.set(pr,flags);return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k)for(const id in k)if(k[id])visualProof[id]++;return f.apply(this,args);};}
 ''')
 # Real save-schema fixture avoids dependence on whether the first city's
 # automatic persistence is localStorage or journal-backed IndexedDB.
 # No renderer, geometry, material, lighting or simulation is mocked.
 fixture={"version":2,"layout":4,"seed":"dawn","player":{"x":728,"z":417,"angle":0,"hp":100,"step":0,
  "stamina":100,"meds":2,"car":-1,"invincible":60},"cars":[],"choices":[],"ending":"","weapons":[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],
  "currentWeapon":0,"elapsed":9,"dayTime":6.9,"kills":0,"wave":0,"waveTime":0,"weatherIndex":0,"weatherTime":999,
  "generated":[],"destroyed":[],"collected":[],"people":[],"zombies":[],"drops":[],
  "supplies":{"water":4,"food":4,"wood":10,"parts":3,"bandages":2,"fuel":1,"molotov":2},
  "groundWetness":0,"spawnTime":100,"fires":[]}
 p.add_init_script("if(!localStorage.getItem('ds.save.2')){const fixture="+json.dumps(fixture)+";fixture.savedRevision=Date.now();localStorage.setItem('ds.save.2',JSON.stringify(fixture));}")
 p.goto("http://localhost/next/?renderer=webgl")
 p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
 p.wait_for_selector("#hud")
 print("Gameplay HUD reached",flush=True)
 try:
  p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=140000)
 except Exception:
  print("FRAME",p.locator("#game").evaluate("(g)=>({...g.dataset})"),p.evaluate("visualProof"),errors,flush=True)
  p.screenshot(path=shots/"frame-diagnostic.png");raise
 print("Native WebGL frame",p.evaluate("visualProof"),flush=True)
 p.locator("#game").dispatch_event("wheel",{"deltaY":-160});p.wait_for_timeout(800)
 p.screenshot(path=shots/"forest-dawn.png")
 print("Saved gameplay forest screenshot",flush=True)
 assert max(ImageStat.Stat(Image.open(shots/"forest-dawn.png").convert("RGB").crop((110,110,690,460))).stddev)>9
 p.keyboard.press("i");p.get_by_role("button",name="Развести костёр",exact=False).click()
 if p.locator("#modal").is_visible():p.keyboard.press("Escape")
 p.wait_for_function("JSON.parse(document.querySelector('#game').dataset.fireVolumes||'{}').smoke>=1 && JSON.parse(document.querySelector('#game').dataset.fireVolumes||'{}').embers>=1 && visualProof.fire>0")
 p.keyboard.down("d");p.wait_for_timeout(650);p.keyboard.up("d")
 p.locator("#game").dispatch_event("wheel",{"deltaY":-380});p.wait_for_timeout(500)
 p.screenshot(path=shots/"forest-fire.png")
 proof=p.evaluate("visualProof");stats=p.evaluate("JSON.parse(document.querySelector('#game').dataset.fireVolumes)")
 status=p.locator("#game").evaluate("(g)=>({renderer:g.dataset.renderer,status:g.dataset.rendererStatus,w:g.width,h:g.height})")
 assert status["renderer"]=="webgl" and 0<stats["embers"]<=48 and 0<stats["smoke"]<=24,(stats,status)
 assert proof["shaft"]>0 and proof["foliage"]>0 and not proof["failed"] and not errors,(proof,errors)
 result={"proof":proof,"fire":stats,"status":status};print("PASS",result,flush=True)
 (shots/"results.json").write_text(json.dumps(result,indent=2));b.close()
