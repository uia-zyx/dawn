"""Probe the real production WebAudio mix, with a genuine user click and mute UI."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
html=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":900,"height":680})
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
 p.add_init_script("""localStorage.setItem('ds.shadows','false');
 localStorage.setItem('ds.quality','low');
 window.audioProof={contexts:0,loops:0,tones:0,noiseBuffers:0,birdBuffers:0,birdPlays:0};
 const Base=window.AudioContext; window.AudioContext=class extends Base{
 constructor(...args){super(...args);audioProof.contexts++;window.ctx=this;}
 createOscillator(){audioProof.tones++;return super.createOscillator();}
 createBuffer(...args){if(args[2]===24000&&args[1]<26400){audioProof.birdBuffers++;}else{audioProof.noiseBuffers++;}return super.createBuffer(...args);}
 createBufferSource(){const source=super.createBufferSource(),start=source.start;source.start=function(...args){
 if(this.loop)audioProof.loops++;else if(this.buffer?.sampleRate===24000&&this.buffer.duration<1.1){audioProof.birdPlays++;}return start.apply(this,args);};return source;}
 createDynamicsCompressor(){const c=super.createDynamicsCompressor(),a=super.createAnalyser();
 a.fftSize=2048;c.connect(a);window.mixAnalyser=a;return c;}
 };
 window.measureMix=()=>{const a=window.mixAnalyser;if(!a)return -1;
 const f=new Float32Array(a.fftSize);a.getFloatTimeDomainData(f);
 return Math.sqrt(f.reduce((s,n)=>s+n*n,0)/f.length);};
 """)
 p.goto("http://localhost/")
 p.locator(".seed input").fill("dawn")
 p.locator("#start").click()
 p.wait_for_selector("#hud",timeout=55000)
 p.wait_for_function("window.ctx?.state==='running'&&audioProof.loops>=5&&audioProof.tones>=6",timeout=55000)
 p.wait_for_function("measureMix()>.0002",timeout=15000)
 # Sample enough independent waveform windows to avoid measuring the attack of a note.
 samples=p.evaluate("""()=>new Promise(resolve=>{let samples=[];let id=setInterval(()=>{samples.push(measureMix());if(samples.length===15){clearInterval(id);resolve(samples)}},90)})""")
 active=p.evaluate("({ ...audioProof, rms:measureMix(), state:ctx.state})")
 active["peakRms"]=max(samples)
 print("ACTIVE",active,flush=True)
 assert active["noiseBuffers"]==1 and .001<active["peakRms"]<.4,active
 p.keyboard.press("Escape")
 p.wait_for_selector("#settings")
 p.locator("#settings").click()
 p.get_by_role("button",name="Звук  ·  вкл",exact=False).click()
 p.wait_for_function("measureMix()<.00003",timeout=15000)
 muted=p.evaluate("({ ...audioProof, rms:measureMix(), muted:localStorage.getItem('ds.mute')})")
 print("MUTED",muted,flush=True)
 assert muted["muted"]=="true"
 assert muted["noiseBuffers"]==1
 assert not errors,errors
 b.close()
