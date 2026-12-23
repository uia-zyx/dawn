"""Actual production-browser gameplay input: audio signal and rendered effect batch.
Run after npm run build. A virtual device is not a GPU or subjective listening test."""
import os,shutil,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700});p.set_default_timeout(60000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 localStorage.setItem("ds.walkDirection","world");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.audioProof={contexts:0,loops:0,transients:0,tones:0};
 const Base=window.AudioContext;window.AudioContext=class extends Base{
 constructor(...args){super(...args);audioProof.contexts++;window.ctx=this;}
 createOscillator(){audioProof.tones++;return super.createOscillator();}
 createBufferSource(){let s=super.createBufferSource(),start=s.start;s.start=function(...args){if(this.loop)audioProof.loops++;else audioProof.transients++;return start.apply(this,args);};return s}
 createDynamicsCompressor(){const c=super.createDynamicsCompressor(),a=super.createAnalyser();a.fftSize=2048;c.connect(a);window.mixAnalyser=a;return c;}
 };
 window.measureMix=()=>{const a=window.mixAnalyser;if(!a)return -1;const f=new Float32Array(a.fftSize);a.getFloatTimeDomainData(f);return Math.sqrt(f.reduce((s,n)=>s+n*n,0)/f.length);};
 window.effectPeak=0;addEventListener("DOMContentLoaded",()=>new MutationObserver(()=>{const n=Number(document.querySelector("#game").dataset.effectSprites||0);effectPeak=Math.max(effectPeak,n)}).observe(document.querySelector("#game"),{attributes:true,attributeFilter:["data-effect-sprites"]}));
 ''')
 p.goto("http://localhost/");p.locator(".seed input").fill("dawn");p.locator("#start").click();p.wait_for_selector("#hud")
 s=raw_save(p);s.pop("episode",None)
 stop=s["waypoints"][0];s["player"].update(x=stop["x"],z=stop["z"]+11,car=-1,hp=100,invincible=100,stamina=100)
 s.update(cars=[],people=[],zombies=[],floor=1,lift=0,dayTime=14)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'")
 warm=json.loads(p.locator("#game").get_attribute("data-shader-warmup"))
 assert warm["completed"]>=15 and warm["failed"]==0,warm
 print("PREPARED",warm,flush=True)
 p.wait_for_function("window.ctx?.state==='running'&&audioProof.loops>=5&&measureMix()>.0001")
 # Player walking generates independent surface particles and layered step sounds.
 initial=p.evaluate("audioProof.transients")
 p.keyboard.down("s")
 try:p.wait_for_function("effectPeak>0 && audioProof.transients>"+str(initial),timeout=45000)
 finally:p.keyboard.up("s")
 print("FOOTSTEP FX",p.evaluate("({peak:effectPeak,...audioProof,rms:measureMix()})"),flush=True)
 p.mouse.move(800,350);p.keyboard.press("g")
 p.wait_for_function("effectPeak>=8",timeout=45000)
 print("GROUND ACTION FX",p.evaluate("({peak:effectPeak,...audioProof,rms:measureMix()})"),flush=True)
 if os.environ.get("DAWN_EFFECT_SHOT"):p.screenshot(path=os.environ["DAWN_EFFECT_SHOT"])
 peak=p.evaluate("effectPeak");assert 8<=peak<=96,peak
 assert not errors,errors
 print("PASS soft action batch, movement effects and audio signal in production WebGL",flush=True)
 b.close()
