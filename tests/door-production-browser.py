"""Offline production gameplay: visible door, real GPU leaf swing and passage."""
from pathlib import Path
import math,os,shutil
from playwright.sync_api import sync_playwright
html=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
out=Path(os.environ.get("DAWN_DOOR_SHOTS","/tmp/dawn103-door-shots"));out.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":1100,"height":760})
 p.add_init_script('localStorage.setItem("ds.walkDirection","world");')
 p.set_default_timeout(55000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 window.doorAngles=[];
 for(const T of [WebGLRenderingContext,WebGL2RenderingContext]){
   const proto=T.prototype,sub=proto.bufferSubData,allocate=proto.bufferData,doors=new WeakSet();
   proto.bufferData=function(target,data,...args){
     const n=typeof data==="number"?data:data?.byteLength;
     if(target===this.ARRAY_BUFFER&&n===48000*4){
       const b=this.getParameter(this.ARRAY_BUFFER_BINDING);
       if(b)doors.add(b);
     }
     return allocate.call(this,target,data,...args);
   };
   proto.bufferSubData=function(target,offset,data,...args){
     // The dedicated 3000-leaf batch's matrix array carries the actual
     // GPU instance transforms. Babylon uploads only active records.
     if(window.doorCenter&&target===this.ARRAY_BUFFER&&ArrayBuffer.isView(data)&&
        doors.has(this.getParameter(this.ARRAY_BUFFER_BINDING))){
       const v=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
       for(let i=0;i<v.length;i+=16){
         if(v[i+5]>2.0&&v[i+5]<2.5&&Math.abs(v[i+12]-doorCenter.x)<1.8&&Math.abs(v[i+14]-doorCenter.z)<1.8&&
            Math.abs(Math.hypot(v[i],v[i+2])-1.705)<.06&&Math.abs(Math.hypot(v[i+8],v[i+10])-.13)<.015)
           doorAngles.push(Math.atan2(-v[i+2],v[i]));
       }
     }
     return sub.call(this,target,offset,data,...args)
   }
 }
 """)
 p.goto("http://localhost/");p.locator(".seed input").fill("dawn");p.locator("#start").click();p.wait_for_selector("#hud")
 s=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 print("START",s["player"]["x"],s["player"]["z"],flush=True)
 # The authored opening places the player two metres in front of the centre
 # of their home's south wall. This locates the actual leaf matrix, not a mock.
 p.evaluate("c=>window.doorCenter=c",dict(x=s["player"]["x"],z=s["player"]["z"]+2))
 p.keyboard.down("s")
 try:p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ОТКРЫТЬ ДВЕРЬ')")
 finally:p.keyboard.up("s")
 p.locator("#game").dispatch_event("wheel",{"deltaY":-1100})
 p.wait_for_timeout(500);p.screenshot(path=out/"prod-closed.png")
 p.keyboard.press("e")
 p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ЗАКРЫТЬ ДВЕРЬ')")
 p.wait_for_timeout(1600);p.screenshot(path=out/"prod-open.png")
 p.keyboard.down("s")
 try:p.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",arg=math.ceil(s["player"]["z"]+3.1))
 finally:p.keyboard.up("s")
 p.keyboard.press("Escape")
 sd=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 assert sd["openDoors"],sd
 angles=p.evaluate("doorAngles")
 print("GPU DOOR ANGLES",sorted(set(round(a,3) for a in angles)),flush=True)
 assert any(abs(a)<.03 for a in angles) and any(.05<abs(a)<1.51 for a in angles) and any(abs(a)>1.54 for a in angles),angles
 print("PASS production actual smooth hinge and walk through",sd["openDoors"],sd["player"]["z"],flush=True)
 assert not errors,errors
 b.close()
