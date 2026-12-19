"""Run after node scripts/sync-vendor.mjs. Requires Python Playwright and Chromium."""
import os, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[2]
def route(request):
 path=urlparse(request.request.url).path.strip('/')
 if not path or path=='blank':
  return request.fulfill(content_type='text/html',body='<body></body>')
 f=root/path
 if f.is_file():return request.fulfill(path=f)
 request.abort()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 def page(ctx=None):
  p=(ctx or b.new_context()).new_page()
  p.set_default_timeout(5000)
  p.route('**/*',route)
  p.goto('http://localhost/blank')
  p.evaluate("""async()=>{
    window.S=await import('/traveller/src/registry-storage.js');
    window.D=await import('/traveller/src/document-registry.js');
    window.C=await import('/traveller/src/campaign-document.js');
    window.key=S.KEY;
    window.start=async()=>{window.st=await S.browserRegistry();window.reg=D.createDocumentRegistry({storage:st})};
    window.GCCAuth={getUser:()=>null,onAuthChange(){}};
  }""")
  for f in ['gcc-sync','gcc-recovery']:p.add_script_tag(url='/gcc/'+f+'.js')
  return p
 a=page()
 a.evaluate("""async()=>{
  const campaign=C.createCampaignDocument({id:'sea',name:'Sea of Suns',characters:[await (await fetch('/traveller/examples/Hawkeye.character.json')).json()]});
  window.original=JSON.stringify({schemaVersion:1,documents:{sea:campaign,asset:{data:'x'.repeat(1444*1024)}},shipCombats:{sea:{closed:true}},shipCombatArchives:{fight:{closed:true}}});
  localStorage[key]=original;
  localStorage['graycloak-traveller-active-campaign-id-v1']='sea';
  localStorage.unrelated='stay';
  for(let n=1048576;n>0;n>>=1){try{for(;;)localStorage.pad=(localStorage.pad||'')+'P'.repeat(n)}catch{}}
 }""")
 original=a.evaluate('GCCRecovery.pack(false,true)')
 a.on('dialog',lambda dlg:dlg.accept())
 a.evaluate('GCCRecovery.open()')
 a.locator('[data-migrate]').click()
 a.wait_for_function("document.querySelector('output').textContent.includes('Verified 2')")
 assert a.evaluate('localStorage[key]===S.FENCE&&localStorage.unrelated==="stay"')
 assert a.evaluate("async()=>await S.snapshot()===original && await S.original()===original")
 a.evaluate("localStorage.test='a'.repeat(1400*1024);localStorage.removeItem('test')")
 assert a.evaluate('GCCRecovery.pack(false,true)')['data']==original['data']
 print('PASS full-quota UI migration, exact backup, combat archives, reclaimed 1400 KiB')
 a.evaluate('start()')
 assert a.evaluate("reg.getActiveCampaignId()==='sea'&&reg.get('sea').identity.name==='Sea of Suns'")
 c=page(a.context)
 c.evaluate("async()=>{await start();st.subscribe(()=>window.changed=true)}")
 a.evaluate("""async()=>{
   window.edits=[];
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(v,k){if(this.name==='documents')edits.push(k);return put.apply(this,arguments)};
   const campaign=reg.get('sea');campaign.identity.name='Meridian';reg.put(campaign);await st.flush();
 }""")
 assert a.evaluate('edits')==['sea']
 c.wait_for_function('window.changed')
 assert c.evaluate("reg.get('sea').identity.name")== 'Meridian'
 assert a.locator('#registry-warning').count()==0
 c.evaluate("async()=>{reg.remove('asset');await st.flush()}")
 a.wait_for_selector('#registry-warning')
 assert a.evaluate("()=>{try{reg.remove('sea');return false}catch{return true}}")
 print('PASS differential writes, cross-tab refresh and stale writer rejection')
 d=page(a.context)
 d.evaluate('start()')
 assert d.evaluate("reg.get('asset')===null")
 d.evaluate('bundle=>GCCRecovery.restore(bundle)',original)
 assert d.evaluate('GCCRecovery.pack(false,true)')['data']==original['data']
 f=page()
 f.evaluate('bundle=>GCCRecovery.restore(bundle)',original)
 assert f.evaluate('GCCRecovery.pack(false,true)')['data']==original['data']
 assert f.evaluate("localStorage[key]===S.FENCE")
 print('PASS restore over existing IndexedDB and into fresh browser')
 f.evaluate("""()=>{localStorage[key]=JSON.stringify({schemaVersion:1,documents:{older:{}}})}""")
 assert f.evaluate("async()=>{try{await S.migrate();return false}catch{return localStorage[key].includes('older')}}")
 f.evaluate('S.keepMigrated()')
 assert f.evaluate('GCCRecovery.pack(false,true)')['data']==original['data']
 g=page()
 g.evaluate("localStorage[key]='broken'")
 assert g.evaluate("async()=>{try{await S.migrate();return false}catch{return localStorage[key]==='broken'}}")
 g.evaluate("""()=>{localStorage[key]='{"schemaVersion":1,"documents":{}}';const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(){if(this.name==='meta')throw Error('quota');return put.apply(this,arguments)}}""")
 assert g.evaluate("async()=>{try{await S.migrate();return false}catch{return JSON.parse(localStorage[key]).schemaVersion===1}}")
 print('PASS older-client conflict, malformed input and failed transaction preserve source')
 b.close()
