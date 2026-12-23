"""Actual built Next/WebGL entry: safe desk marker, button-only answers and saved sheet resume."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':0,'office':1,'sheet':0,'morning':True},'player':{'x':-214.5,'z':-96.15,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':8.2,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':800,'height':560});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 def open_desk():
  p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
  p.keyboard.press('q');d=p.get_by_test_id('office-terminal');d.wait_for();assert not d.locator('input,textarea,[contenteditable=true]').count();return d
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');desk=open_desk()
 desk.get_by_role('button',name='Заявка 19',exact=True).click();desk.get_by_role('button',name='Проверить ответ').click();desk.get_by_text('Данные не сошлись',exact=False).wait_for()
 desk.get_by_role('button',name='Заявка 28',exact=True).click();desk.get_by_role('button',name='Проверить ответ').click();desk.locator('.desk-feedback.ok').wait_for();desk.get_by_role('button',name='Следующий лист').click();desk.get_by_text('Адрес объекта',exact=True).wait_for()
 p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).episode.sheet===1")
 if os.environ.get('DAWN_OFFICE_SHOT'):p.screenshot(path=os.environ['DAWN_OFFICE_SHOT'])
 p.reload();desk=open_desk();desk.get_by_text('Адрес объекта',exact=True).wait_for();desk.get_by_role('button',name='PH-17',exact=True).click();desk.get_by_role('button',name='Проверить ответ').click();desk.locator('.desk-feedback.ok').wait_for();desk.get_by_role('button',name='Следующий лист').click();desk.get_by_text('Цепочка обработки',exact=True).wait_for()
 save=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))");assert save['episode']['office']==1 and save['episode']['sheet']==2 and save['episode']['step']==0 and not save['zombies'] and not errors
 print('PASS button-only wrong/retry, sheet persists through reload, no zombies/errors',flush=True);b.close()
