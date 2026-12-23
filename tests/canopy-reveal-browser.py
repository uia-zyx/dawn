"""Actual WebGL game, low/high: player-only canopy mask and unchanged leaf shadows.
Build `npm run build:next -- --base /next/` first. Use DAWN_CANOPY_DIST for an
alternate build directory and DAWN_CANOPY_PRESETS=low,high by default.
No mocked geometry/material or hidden player-marker UI.
"""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image,ImageStat
import json,mimetypes,os,shutil
root=Path(os.environ.get("DAWN_CANOPY_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
shots=Path(os.environ.get("DAWN_CANOPY_SHOTS","/tmp/dawn-canopy-shots"));shots.mkdir(parents=True,exist_ok=True)
fixture={"version":2,"layout":4,"seed":"dawn","player":{"x":733,"z":417,"angle":0,"hp":100,"step":0,"stamina":100,"meds":2,"car":-1,"invincible":60},"cars":[],"choices":[],"ending":"","weapons":[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],"currentWeapon":0,"elapsed":9,"dayTime":6.9,"kills":0,"wave":0,"waveTime":0,"weatherIndex":0,"weatherTime":999,"generated":[],"destroyed":[],"collected":[],"people":[],"zombies":[],"drops":[],"supplies":{"water":4,"food":4,"wood":10,"parts":3,"bandages":2,"fuel":1,"molotov":2},"groundWetness":0,"spawnTime":100,"fires":[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 results={}
 for preset in os.environ.get("DAWN_CANOPY_PRESETS","low,high").split(','):
  p=b.new_page(offline=True,viewport={"width":800,"height":560});p.set_default_timeout(220000)
  errors=[];p.on("pageerror",lambda e:(errors.append(str(e)),print("PAGEERROR",str(e),flush=True)))
  p.on("console",lambda m:(errors.append(m.text[:3000]),print("CONSOLE",m.text[:1400],flush=True)) if m.type=="error" or "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
  def serve(r):
   path=urlparse(r.request.url).path.removeprefix("/next/").lstrip("/") or "index.html";f=root/path
   if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
   r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
  p.route("http://localhost/**",serve)
  p.add_init_script('localStorage.setItem("ds.shadows",'+json.dumps("true" if preset=="high" else "false")+');localStorage.setItem("ds.quality",'+json.dumps(preset)+');localStorage.setItem("ds.grain","false");if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
  p.add_init_script(r'''
  window.revealProof={draw:0,shadowDraw:0,cutoutShadowDraw:0,shadowMask:0};
  const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
  const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
  q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
  q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);
   const reveal=s.includes("dawnCanopyFocus")&&s.includes("canopyKeep")&&s.includes("canopyRadius");const shadow=s.includes("vDepthMetricSM")&&s.includes("depthSM=");
   const cutout=shadow&&s.includes("alphaFromAlphaTexture");if(shadow&&reveal)revealProof.shadowMask++;
   if(reveal||shadow)programs.set(pr,{reveal,shadow,cutout});return r};
  q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const flags=active.get(this);if(flags){if(flags.reveal)revealProof.draw++;if(flags.shadow)revealProof.shadowDraw++;if(flags.cutout)revealProof.cutoutShadowDraw++;}return f.apply(this,args);};}
  ''')
  print('START',preset,flush=True);p.goto("http://localhost/next/?renderer=webgl",wait_until="domcontentloaded");p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click();p.wait_for_selector("#hud")
  try:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl' && revealProof.draw>0",polling=700,timeout=220000)
  except Exception:
   print('FAIL',preset,p.locator('#game').evaluate('(g)=>({...g.dataset})'),p.evaluate('revealProof'),errors,flush=True);raise
  proof=p.evaluate("revealProof");print('NATIVE',preset,proof,flush=True)
  file=shots/(preset+"-canopy.png");p.screenshot(path=file);print('SCREEN',file,flush=True)
  status=p.locator('#game').evaluate('(g)=>({renderer:g.dataset.renderer,status:g.dataset.rendererStatus,w:g.width,h:g.height})')
  stats=ImageStat.Stat(Image.open(file).convert('RGB').crop((350,230,450,330)))
  assert status['renderer']=='webgl' and proof['draw']>0 and proof['shadowMask']==0 and max(stats.stddev)>10 and not errors,(status,proof,errors)
  if preset=='high':assert proof['shadowDraw']>0 and proof['cutoutShadowDraw']>0,proof
  results[preset]={'proof':proof,'renderer':status,'centerStdDev':stats.stddev};p.close()
 print('PASS',results,flush=True);(shots/'results.json').write_text(json.dumps(results,indent=2));b.close()
