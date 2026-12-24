"""Actual production Next/WebGL unavailable story car, journal recovery, drive, save/reload and crash."""
import json,mimetypes,os,shutil,math
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);expected=os.environ.get('DAWN_EXPECT_GUIDANCE','1')=='1';mode=os.environ.get('DAWN_DACHA_MODE','fuel')
park={'x':-16,'z':25.35};angle=-math.pi/2
car={**park,'angle':angle,'hp':160,'maxHp':160,'color':0x346d80,'speed':0,'vx':0,'vz':0,'hitCD':0,'fuel':0 if mode=='fuel' else 100,'style':'sedan','episodeRole':'dacha','waterlog':.95 if mode=='flooded' else 0}
if mode=='burned':car.update(hp=75,fire=12,wreckKind='burned')
if mode=='flooded':car.update(wreckKind='flooded')
if mode=='skip':car.update(hp=75,fire=0,wreckKind='burned')
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':1,'office':9,'morning':True},'player':{**park,'angle':angle,'hp':100,'step':0,'stamina':100,'meds':2,'car':0,'invincible':60}, 'cars':[car],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':17.9,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
if mode=='skip':fixture['player'].update(x=park['x']+45,car=-1)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[]
 def err(m):errors.append(str(m)[:2500]);print("ERROR",str(m)[:2500],flush=True)
 p.on('pageerror',err);p.on('console',lambda m:err(m.text) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 def saved():
  return p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 def checkpoint():
  return p.evaluate("JSON.parse(localStorage.getItem('ds.checkpoint.1'))")
 def click(name):p.get_by_role('button',name=name,exact=True).click()
 def goal(s):p.wait_for_function("s=>document.querySelector('#wave')?.innerText.includes(s)",arg=s)
 def native():
  try:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=180000)
  except Exception:
   print('NATIVE TIMEOUT',p.locator('#game').evaluate('(g)=>({...g.dataset})'),errors,flush=True);raise
 def shot(name):
  if os.environ.get('DAWN_DACHA_SHOTS'):p.screenshot(path=str(Path(os.environ['DAWN_DACHA_SHOTS'])/(name+'.png')))
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');native()
 if mode=='burned':
  p.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=240000)
  camp=saved();assert camp['episode']['step']==2 and camp['player']['car']==-1 and camp['episode']['office']==9,camp['episode']
  print('PASS burning car recovery',camp['episode'],camp['player']['hp'],flush=True)
  shot('burned-aftermath');b.close();raise SystemExit(0)
 if mode=='skip':
  assert not p.locator('#film').count() and saved()['episode']['step']==1
  p.keyboard.press('j');click('Продолжить сюжет после аварии');click('Подтвердить пропуск поездки')
  p.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=240000)
  camp=saved();assert camp['episode']['step']==2 and camp['episode']['office']==9 and camp['player']['car']==-1
  assert checkpoint()['key']=='episode:2'
  mark={'id':32,'mark':'episode:2'}
  assert camp.get('pendingScene')==mark and json.loads(checkpoint()['core']).get('pendingScene')==mark
  # The actual progression was already committed; reloading the scene must
  # only restore the narrative, never re-run arrival or add another car.
  def durable():
   return p.evaluate("""()=>new Promise((resolve,reject)=>{const r=indexedDB.open('keyval-store');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const q=r.result.transaction('keyval').objectStore('keyval').get('ds.save.2');q.onerror=()=>reject(q.error);q.onsuccess=()=>resolve(q.result?JSON.parse(q.result.core):null)}})""")
  p.wait_for_function("""()=>new Promise((resolve)=>{const r=indexedDB.open('keyval-store');r.onerror=()=>resolve(false);r.onsuccess=()=>{const q=r.result.transaction('keyval').objectStore('keyval').get('ds.save.2');q.onerror=()=>resolve(false);q.onsuccess=()=>resolve(q.result&&JSON.parse(q.result.core).pendingScene?.id===32)}})""")
  assert durable()['pendingScene']==mark
  original_cp=checkpoint()
  shot('explicit-skip-aftermath')
  def reload_continue():
   p.reload()
   p.wait_for_function("document.querySelector('#start')||document.querySelector('#film')",timeout=120000)
   if p.locator('#start').is_visible():
    label=p.locator('#start').inner_text();print('RELOAD MENU',repr(label),'errors',errors,flush=True)
    if 'ПРОДОЛЖИТЬ' not in label:
     Path(os.environ.get('DAWN_DACHA_SHOTS','/tmp'),'failed-camp-save.json').write_text(json.dumps(saved(),ensure_ascii=False))
     raise AssertionError('Saved progress not recognized: '+label)
    p.locator('#start').click()
   else:print('RELOAD AUTO-RESUME',flush=True)
  reload_continue();p.get_by_role('heading',name='ДВА МЕСЯЦА',exact=False).wait_for();native()
  assert saved()['pendingScene']==mark and saved()['supplies']==camp['supplies']
  shot('reloaded-camp-scene')
  p.keyboard.press('Escape');goal('Лазарет лагеря')
  cleared=saved();assert not cleared.get('pendingScene') and cleared['episode']==camp['episode'] and cleared['supplies']==camp['supplies'] and cleared['player']['hp']==camp['player']['hp']
  assert sum(c.get('episodeRole')=='dacha' for c in cleared['cars'])==sum(c.get('episodeRole')=='dacha' for c in camp['cars'])
  assert checkpoint()==original_cp
  reload_continue();p.wait_for_selector('#hud');native();assert not p.locator('#film').count()
  p.keyboard.press('Escape');p.wait_for_selector('#menu');p.click('#checkpoint')
  with p.expect_navigation():click('Восстановить')
  p.get_by_role('heading',name='ДВА МЕСЯЦА',exact=False).wait_for();assert saved()['pendingScene']==mark
  p.keyboard.press('Escape');goal('Лазарет лагеря')
  assert not saved().get('pendingScene') and saved()['supplies']==camp['supplies'] and checkpoint()==original_cp
  print('PASS explicit distant-wreck skip, camp scene durable reload/skip and checkpoint, no duplicated arrival or resources',camp['episode'],checkpoint()['key'],flush=True)
  assert not errors,errors
  b.close();raise SystemExit(0)
 p.wait_for_selector('#carHealth');p.keyboard.press('q')
 if expected:
  p.wait_for_function("document.querySelector('#message')?.innerText.includes('[J]')")
  assert 'не на ходу' in p.locator('#wave').inner_text().lower()
  assert 'Езжайте к выезду' not in p.locator('#message').inner_text()
  assert ('Двигатель залит' if mode=='flooded' else 'Топливо закончилось') in p.locator('#message').inner_text()
 else:
  p.wait_for_function("document.querySelector('#message')?.innerText.includes('Езжайте к выезду')")
  assert 'Дорога на дачу' in p.locator('#wave').inner_text()
 print('GUIDANCE',mode,'goal',p.locator('#wave').inner_text(),'tip',p.locator('#tip').inner_text(),'message',p.locator('#message').inner_text(),'renderer',p.locator('#game').get_attribute('data-renderer'),flush=True)
 shot('unavailable-after' if expected else 'unavailable-before')
 assert not errors,errors
 if not expected or os.environ.get('DAWN_GUIDANCE_ONLY')=='1':b.close();raise SystemExit(0)
 # The actual Journal action must recover a usable car without losing work.
 p.keyboard.press('j');click('Вернуть машину на парковку');click('Вернуть машину')
 p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).player.car===-1")
 back=saved();cp=checkpoint();assert back['episode']['office']==9 and back['episode']['step']==1
 assert cp['key']=='episode:1',cp['key']
 cars=[c for c in back['cars'] if c.get('episodeRole')=='dacha']
 assert len(cars)==1 and cars[0]['fuel']==100 and cars[0]['hp']==160,cars
 assert math.hypot(back['player']['x']-park['x'],back['player']['z']-park['z'])<3.7
 print('RECOVERED',back['player'],cars[0],'cp',cp['key'],flush=True)
 shot('recovered-park')
 p.keyboard.press('e')
 try:p.wait_for_selector('#carHealth',timeout=90000)
 except Exception:
  print('MOUNT TIMEOUT',p.locator('#worldInfo').text_content(),p.locator('#tip').text_content(),saved()['player'],flush=True);raise
 print('MOUNTED HUD',p.locator('#worldInfo').text_content(),p.locator('#ammo').text_content(),flush=True)
 native()
 mounted=saved()
 assert mounted['cars'][mounted['player']['car']]['episodeRole']=='dacha'
 p.keyboard.down('w')
 try:
  p.wait_for_function("document.querySelector('#worldInfo')?.dataset.worldX && Number(document.querySelector('#worldInfo').dataset.worldX)<=-34",polling=350,timeout=240000)
 except Exception:
  print('DRIVE TIMEOUT',p.locator('#worldInfo').text_content(),p.locator('#ammo').text_content(),p.locator('#tip').text_content(),errors,flush=True);raise
 finally:p.keyboard.up('w')
 p.keyboard.press('Escape');p.wait_for_function("document.querySelector('#menu')!==null")
 traveled=saved()
 assert traveled['episode']['step']==1 and traveled['player']['x']<-30 and traveled['player']['car']>=0
 assert checkpoint()['key']==cp['key'] and checkpoint()['rev']==cp['rev']
 print('DRIVE SAVED',traveled['player'],'cp',checkpoint()['key'],flush=True)
 p.reload();p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#carHealth');native()
 p.keyboard.down('w')
 try:
  p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).cars.some(car=>car.episodeRole==='cross-traffic')",polling=350,timeout=240000)
  crossing=saved();print('CROSSING',crossing['episode'],crossing['player'],flush=True)
  p.get_by_role('heading',name='ДВА МЕСЯЦА',exact=False).wait_for(timeout=240000)
 finally:p.keyboard.up('w')
 camp=saved();roles={c.get('episodeRole'):c for c in camp['cars'] if c.get('episodeRole')}
 assert camp['episode']['step']==2 and camp['episode']['office']==9 and camp['player']['car']==-1
 assert set(roles)=={'dacha','cross-traffic'} and all(c['hp']<c['maxHp'] for c in roles.values()),roles
 assert 'в твою машину врезался фургон' in p.locator('#film p').inner_text()
 assert checkpoint()['key']=='episode:2' and checkpoint()['rev']>cp['rev']
 print('CAMP',camp['episode'],'cp',checkpoint()['key'],'crashed',[(k,c['hp']) for k,c in roles.items()],flush=True)
 shot('actual-collision-aftermath')
 p.keyboard.press('Escape');goal('Лазарет лагеря')
 assert not errors,errors
 shot('medical-camp')
 # Walk from the actual arrival coordinates, then restore the authored
 # camp checkpoint rather than teleporting via a modified save.
 from_refuge=saved()['player'];target=camp['episodeWaypoints'][2];camp_cp=checkpoint()
 assert math.hypot(target['x']-from_refuge['x'],target['z']-from_refuge['z'])>2.8
 def walk_to_clinic():
  keys=['d' if target['x']>from_refuge['x'] else 'a','s' if target['z']>from_refuge['z'] else 'w']
  for key in keys:p.keyboard.down(key)
  try:
   p.wait_for_function(r"()=>{const t=document.querySelector('#wave')?.innerText||'';const m=t.match(/(\d+)\s*м/);return m&&+m[1]<=2}",polling=200,timeout=90000)
  finally:
   for key in keys:p.keyboard.up(key)
 walk_to_clinic()
 p.keyboard.press('Escape');p.wait_for_function("document.querySelector('#menu')!==null")
 ordinary_camp=saved();assert ordinary_camp['savedRevision']>camp_cp['rev']
 assert math.hypot(ordinary_camp['player']['x']-from_refuge['x'],ordinary_camp['player']['z']-from_refuge['z'])>1
 assert checkpoint()==camp_cp
 p.click('#checkpoint')
 with p.expect_navigation():click('Восстановить')
 p.wait_for_selector('#hud');p.wait_for_function("!document.querySelector('#menu') && !sessionStorage.getItem('ds.resumeCheckpoint')");native()
 restored=saved();core=json.loads(camp_cp['core'])
 assert restored['episode']==core['episode'] and restored['player']['x']==core['player']['x'] and restored['player']['z']==core['player']['z']
 assert restored['savedRevision']>ordinary_camp['savedRevision'] and checkpoint()==camp_cp
 assert restored.get('pendingScene',{}).get('id')==31
 p.get_by_role('heading',name='ДВА МЕСЯЦА',exact=False).wait_for()
 p.keyboard.press('Escape');goal('Лазарет лагеря')
 assert not saved().get('pendingScene')
 print('CAMP CHECKPOINT RESTORED',restored['episode'],restored['player'],'cp',checkpoint()['key'],flush=True)
 shot('camp-checkpoint-restored')
 walk_to_clinic()
 p.keyboard.press('q');click('Поговорить с Ниной')
 p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).episode.step===3")
 progressed=saved();assert progressed['episode']['step']==3 and progressed['episode']['office']==9
 assert math.hypot(progressed['player']['x']-from_refuge['x'],progressed['player']['z']-from_refuge['z'])>1
 print('WALKED TO NINA',from_refuge,progressed['player'],'step',progressed['episode']['step'],flush=True)
 assert not errors,errors
 shot('nina-contact')
 b.close()
