"""Capture the real metro pavement shoulder from a stopped car in WebGL.

Set DAWN_DIST, DAWN_CHROMIUM when necessary, and an existing folder
DAWN_DACHA_SHOTS for the PNG. The original seed generates all terrain and
geometry. Hold the brake so both compared frames use the same car pose.
"""
import json,mimetypes,os,shutil,math
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST'])
x,z,angle=200.37,160.61,0
point={'x':x,'z':z}
car={'x':x,'z':z,'angle':angle,'speed':0,'vx':0,'vz':0,'hp':160,'maxHp':160,'color':0x4072ba,'hitCD':0,'fuel':70,'style':'sedan','wheelsLost':0,'looseWheels':[],'panels':{'left':0,'right':0,'front':0,'rear':0},'fire':0,'waterlog':0,'exploded':False,'bog':{'sink':0,'release':0,'last':0}}
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':3,'office':9,'morning':False},'player':{**point,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':0,'invincible':60}, 'cars':[car],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':13.0,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[], 'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[]
 def err(m):errors.append(str(m)[:2500]);print("ERROR",str(m)[:2500],flush=True)
 p.on('pageerror',err);p.on('console',lambda m:err(m.text) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","'+os.environ.get('DAWN_QUALITY','low')+'");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 def saved():
  return p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 def native():
  try:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=180000)
  except Exception:
   print('NATIVE TIMEOUT',p.locator('#game').evaluate('(g)=>({...g.dataset})'),errors,flush=True);raise
 def shot(name):
  if os.environ.get('DAWN_DACHA_SHOTS'):p.screenshot(path=str(Path(os.environ['DAWN_DACHA_SHOTS'])/(name+'.png')))
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#carHealth');p.keyboard.down('Space');native()
 p.locator('#game').dispatch_event('wheel',{'deltaY':-850});p.wait_for_timeout(500)
 print('PROFILE',p.locator('#game').get_attribute('data-renderer'),p.locator('#worldInfo').inner_text(),p.locator('#wave').inner_text(),flush=True)
 assert math.hypot(saved()['player']['x']-point['x'],saved()['player']['z']-point['z'])<.1,saved()['player']
 pos=p.locator('#worldInfo').evaluate('(m)=>({x:+m.dataset.worldX,z:+m.dataset.worldZ})');print('LIVE_CAR_POS',pos,flush=True);assert math.floor(x)==pos['x'] and math.floor(z)==pos['z'],pos
 print('CAR_SAVE',saved()['cars'][:1],flush=True)
 assert any(abs(v['x']-x)<.05 and abs(v['z']-z)<.05 and v['hp']==160 for v in saved()['cars']),saved()['cars']
 shot('civic-edge-car')
 p.keyboard.press('Escape');p.keyboard.up('Space');p.wait_for_timeout(400);end=saved();print('FINAL_SAVE',end['player'],end['cars'][end['player']['car']],flush=True);assert math.hypot(end['cars'][end['player']['car']]['x']-x,end['cars'][end['player']['car']]['z']-z)<.1,end['cars'][end['player']['car']]
 assert not errors,errors
 b.close()
