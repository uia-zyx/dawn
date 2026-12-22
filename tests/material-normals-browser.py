"""Prove the actual uploaded normal/height array is bound in drawn PBR shaders."""
import os,shutil,math
from pathlib import Path
from copy import deepcopy
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_NORMAL_SHOTS","/tmp/dawn104-normal-shots"));shots.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1100,"height":760})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:3000]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.normalProof={atlas:0,mip:0,terrain:0,blocks:0,boundTerrain:false,boundBlocks:false,wet:false,cloud:false,failed:[]};
 const q=WebGL2RenderingContext.prototype,source=q.shaderSource,compile=q.compileShader,link=q.linkProgram,use=q.useProgram,upload=q.texImage3D,mipmap=q.generateMipmap;
 const sources=new WeakMap(),programs=new WeakMap(),atlases=new WeakSet(),active=new WeakMap(),seen=new WeakSet();
 q.texImage3D=function(...a){const ret=upload.apply(this,a);
 if(a[0]===this.TEXTURE_2D_ARRAY&&a[3]===128&&a[4]===128&&a[5]===9&&a[9]?.length===128*128*9*4){
  const t=this.getParameter(this.TEXTURE_BINDING_2D_ARRAY);if(t){atlases.add(t);normalProof.atlas++;}
 }return ret;};
 q.generateMipmap=function(target){if(target===this.TEXTURE_2D_ARRAY&&atlases.has(this.getParameter(this.TEXTURE_BINDING_2D_ARRAY)))normalProof.mip++;return mipmap.call(this,target)};
 q.shaderSource=function(sh,s){sources.set(sh,s);return source.call(this,sh,s)};
 q.compileShader=function(sh){const r=compile.call(this,sh);if((sources.get(sh)||"").includes("dawnNormalHeightMap")&&!this.getShaderParameter(sh,this.COMPILE_STATUS))normalProof.failed.push(this.getShaderInfoLog(sh));return r};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>sources.get(sh)||"").join("\n");const r=link.call(this,pr);
 const kind=s.includes("DAWN_NORMAL_HEIGHT_TERRAIN")?"terrain":s.includes("DAWN_NORMAL_HEIGHT_BLOCKS")?"blocks":null;
 if(kind&&this.getProgramParameter(pr,this.LINK_STATUS)&&s.includes("normalDistributionFunction_TrowbridgeReitzGGX")&&s.includes("textureGrad(dawnNormalHeightMap")){
 const loc=this.getUniformLocation(pr,"dawnNormalHeightMap");
 if(loc!==null)programs.set(pr,{kind,loc,pr,wet:s.includes("DAWN_NATIVE_WET_BRDF"),cloud:s.includes("DAWN_DIRECTIONAL_CLOUD")});
 }return r};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return use.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;
 q[name]=function(...args){const a=active.get(this);if(a){
 normalProof[a.kind]++;normalProof.wet||=a.wet;normalProof.cloud||=a.cloud;
 if(!seen.has(a.pr)){const slot=this.getUniform(a.pr,a.loc),before=this.getParameter(this.ACTIVE_TEXTURE);
 this.activeTexture(this.TEXTURE0+slot);const bound=atlases.has(this.getParameter(this.TEXTURE_BINDING_2D_ARRAY));this.activeTexture(before);
 if(bound){seen.add(a.pr);if(a.kind==="terrain")normalProof.boundTerrain=true;else normalProof.boundBlocks=true;}
 }
 }return f.apply(this,args)};
 }
 """.replace('"medium"','"'+os.environ.get("DAWN_NORMAL_QUALITY","medium")+'"'))
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 base=raw_save(p);base.pop("episode",None)
 for name,x,z,hour,weather,wet in [
  ("city-sun", -178.15,-74.52,14.2,0,0),
  ("wet-city", -178.15,-74.52,14.2,1,.95),
  ("alpine-stone",368242,-42026,8.4,0,0)]:
  if os.environ.get("DAWN_NORMAL_CASE") not in (None,name):continue
  s=deepcopy(base)
  s.update(people=[],zombies=[],dayTime=hour,front=weather,weatherIndex=weather,weatherTime=999,groundWetness=wet)
  s["player"].update(x=x,z=z,car=-1)
  for cx in range(math.floor(x/56)-3,math.floor(x/56)+4):
   for cz in range(math.floor(z/56)-3,math.floor(z/56)+4):s["generated"].append(f"pressure:{cx}:{cz}")
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
  p.wait_for_function("normalProof.boundTerrain&&normalProof.boundBlocks&&normalProof.terrain>4")
  assert p.locator("#game").get_attribute("data-renderer")=="webgl"
  result=p.evaluate("normalProof")
  assert result["atlas"]==1 and result["mip"]>=1 and not result["failed"] and result["wet"] and result["cloud"],result
  p.locator("#game").dispatch_event("wheel",{"deltaY":-750})
  p.wait_for_timeout(800);p.screenshot(path=shots/(name+".png"))
  print("PASS",name,result,flush=True)
 assert not errors,errors
 b.close()
