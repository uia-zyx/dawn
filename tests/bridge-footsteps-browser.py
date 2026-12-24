"""Actual dry bridge, normal input, existing PCM fingerprint proof.
Chrome output is muted; no audio is generated or delivered by the test.
Run `npm run build:next -- --base /next/` before testing.
"""
import base64,json,mimetypes,os,re,shutil,struct
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
source=Path(os.environ.get('DAWN_BANK_SOURCE',Path(__file__).resolve().parents[1]/'src/config/footstepBank'))
bank={}
for f in source.glob('*.ts'):
 for i,s in enumerate(re.findall(r'"([A-Za-z0-9+/=]{100,})"',f.read_text())):
  pcm=base64.b64decode(s);h=2166136261
  for (value,) in struct.iter_unpack('<H',pcm):h=((h^value)*16777619)&0xffffffff
  bank[f'{len(pcm)//2}:{h}']={'surface':f.stem,'variant':i}
assert len(bank)==96,'existing footstep bank not found or duplicated'
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':-1001.4127915427856,'z':-766.1416024264018,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':12.5,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[f'pressure:{i}:{j}' for i in range(-21,-14) for j in range(-17,-10)],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox','--mute-audio']);p=b.new_page(offline=True,viewport={'width':640,'height':480});p.set_default_timeout(120000)
 errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',str(e),flush=True)))
 p.on('console',lambda m:print(m.type,m.text[:400],flush=True) if m.type in ('warning','error') or 'Babylon.js' in m.text or 'FOOT' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");localStorage.setItem("ds.mute","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.footProof={plays:[],states:[],resumes:0};const Base=window.AudioContext;window.AudioContext=class extends Base{constructor(...a){super(...a);window.ctx=this;footProof.states.push(this.state);this.addEventListener('statechange',()=>footProof.states.push(this.state));}resume(){footProof.resumes++;return super.resume();}createBufferSource(){let s=super.createBufferSource(),start=s.start;const ctx=this;s.start=function(...args){if(!this.loop&&this.buffer?.sampleRate===32000){let d=this.buffer.getChannelData(0),peak=0,energy=0,hash=2166136261;for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));energy+=d[i]*d[i];hash=Math.imul(hash^(Math.round(d[i]*32767)&65535),16777619)>>>0;}const pos=document.querySelector('#worldInfo')?.dataset;footProof.plays.push({length:d.length,hash,peak,rms:Math.sqrt(energy/d.length),rate:this.playbackRate.value,state:ctx.state,t:ctx.currentTime,x:+pos?.worldX,z:+pos?.worldZ});console.log('FOOT_PLAY',JSON.stringify(footProof.plays.at(-1)));if(footProof.plays.length===3)window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyS',key:'s'}));}return start.apply(this,args);};return s;}}''')
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.evaluate('footProof'),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=140000); print('WEBGL',p.locator('#worldInfo').inner_text(),p.evaluate('footProof'),flush=True)
 p.keyboard.down('s')
 try:p.wait_for_function('footProof.plays.length>=3',polling=250,timeout=140000)
 finally:p.keyboard.up('s')
 plays=p.evaluate('footProof.plays');result=[{**a,**bank.get(f"{a['length']}:{a['hash']}",{'surface':'unknown'})} for a in plays]
 print('BRIDGE',json.dumps(result),p.locator('#worldInfo').inner_text(),flush=True)
 expected=os.environ.get('DAWN_EXPECT_SURFACE','water');assert len(result)>=3 and all(a['surface']==expected and a['state']=='running' for a in result),result
 assert all(a['z']>=-767 and a['z']<=-760 for a in result),result
 assert not errors,errors
 if os.environ.get('DAWN_SHOT'):p.screenshot(path=os.environ['DAWN_SHOT'])
 print('PASS native existing-bank bridge stepping',expected,flush=True);b.close()
