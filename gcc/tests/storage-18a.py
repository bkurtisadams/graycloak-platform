"""Run with Python Playwright and Chromium. No network or project credentials."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 ctx=b.new_context()
 ctx.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<span id="travel-sync"></span>'))
 def page(fill=False,noidb=False):
  p=ctx.new_page()
  p.on('pageerror',lambda e:print('ERROR',e))
  p.goto('http://test.local/')
  if fill:p.evaluate("""()=>{for(let n=1024*1024;n>=1;n>>=1){try{while(true)localStorage.pad=(localStorage.pad||'')+'x'.repeat(n)}catch{}}}""")
  if noidb:p.evaluate('()=>{indexedDB.open=()=>{throw Error("disabled")}}')
  p.add_script_tag(content="""
    const key='gh-journey-active:A:Val',loc='gcc-loc-A-Val';
    const ADNDWhere={pc:'Val',camp:()=>'A',scoped:x=>x+':A:Val',key:()=>loc,clockKey:()=>'gcc-clock:A:Val'};
    const GCCAuth={getUser:()=>({uid:'u'})}, ADNDParty={ready:()=>true};
    let remote,fail=false,writes=0;
    const db={collection(){return this},doc(){return this},async runTransaction(fn){
      if(fail)throw Object.assign(Error('Offline'),{code:fail});
      await fn({get:async()=>({data:()=>remote}),set:(ref,val)=>{writes++;remote=val}});
    }};
    const firebase={firestore:()=>db};
  """)
  for f in ['gcc-travel-save.js','gcc-travel-storage.js']:p.add_script_tag(path=str(root/f))
  p.evaluate('GHSave.ready')
  p.evaluate('GHSave.flush()')
  return p
 def put(p,x):p.evaluate('async x=>{GHSave.setItem(key,x);await GHSave.flush()}',x)
 def read(p):return p.evaluate('GHSave.getItem(key)')
 a=page(True)
 put(a,'old')
 assert a.evaluate('GHSave.overflow()')
 c=page()
 assert read(c)=='old'
 put(c,'new')
 assert read(page())=='new'
 a.reload()
 a.add_script_tag(path=str(root/'gcc-travel-save.js'))
 a.evaluate('GHSave.ready')
 a.evaluate('GHSave.flush()')
 assert read(page())=='new'
 stale=page()
 c.evaluate('async()=>{GHSave.removeItem(key);await GHSave.flush()}')
 put(stale,'resurrect')
 assert stale.evaluate('GHSave.conflict()') and read(page())==None
 print('PASS quota, reload, stale tab after removal')
 d=page()
 d.evaluate("""()=>{fail='unavailable';GHSave.setItem(loc,'{"kind":"world"}');GHTravelBackup.save(true)}""")
 d.wait_for_function("GHTravelBackup.status().includes('unavailable')")
 d.close()
 e=page()
 e.evaluate('()=>{GHTravelBackup.start()}')
 e.wait_for_function('writes===1')
 assert e.evaluate("JSON.parse(remote.payload)[0]")=='{"kind":"world"}'
 e.evaluate("""()=>{remote={revision:'foreign',payload:'different'};GHTravelBackup.save(true)}""")
 e.wait_for_function("GHTravelBackup.status().includes('Different cloud')")
 assert e.evaluate('writes')==1
 print('PASS offline retry after reload, foreign checkpoint conflict')
 f=page(noidb=True)
 f.evaluate("""()=>{GHSave.setItem(loc,'{"kind":"world"}');GHSave.setItem(key,'flying');GHTravelBackup.save(true)}""")
 f.wait_for_function('writes===1')
 assert f.evaluate('JSON.parse(remote.payload)[2]')=='flying'
 assert f.evaluate('GHTravelBackup.safe()')
 f.evaluate("()=>{fail='permission-denied';GHSave.setItem(key,'next');GHTravelBackup.save(true)}")
 assert not f.evaluate('GHTravelBackup.safe()')
 assert 'permission-denied' in f.evaluate('GHTravelBackup.status()')
 print('PASS full localStorage and disabled IndexedDB with cloud acknowledgement')
 g=page()
 g.add_script_tag(path=str(root/'gcc-data.js'))
 g.add_script_tag(content=(root/'gcc-sync.js').read_text().replace('    isActive,',"""    test(){_uid='u';_db=db;patchGCC()},isActive,"""))
 g.evaluate("""()=>{localStorage.clear();GCCSync.test();db.set=async()=>{writes++;if(fail)throw Error('rejected')};GCC.save('gcc-campaigns',[1])}""")
 g.evaluate('GCCSync.flushPendingSaves()')
 assert g.evaluate('writes')==1
 g.evaluate('()=>{fail=true}')
 result=g.evaluate('GCCSync.syncNow()')
 assert not result['ok'] and result['pushed']==0,result
 g.evaluate("""()=>{Storage.prototype.setItem=()=>{throw Error('full')};GCC.save('gcc-campaigns',[2])}""")
 result=g.evaluate('GCCSync.syncNow()')
 assert not result['ok'] and result['pushed']==0,result
 print('PASS single write, rejected cloud, stale local blocked')
 h=page()
 h.add_script_tag(path=str(root/'gcc-data.js'))
 h.add_script_tag(content=(root/'gcc-sync.js').read_text().replace('    isActive,',"""    test(){_uid='u';_db=db;patchGCC()},isActive,"""))
 h.evaluate("""()=>{localStorage.clear();GCCSync.test();window.events=[];fail=true;
 db.set=async v=>{events.push(v.ids?'manifest':'item');if(fail)throw Object.assign(Error('denied'),{code:'permission-denied'})};
 GCC.save('gcc-add1e-chars',[{_id:'Val'}])}""")
 h.evaluate('GCCSync.flushPendingSaves()')
 assert h.evaluate('events')==['item']
 assert h.evaluate("GCCSync.issues()['gcc-add1e-chars']")=='permission-denied'
 h.evaluate('()=>{fail=false}')
 assert h.evaluate('GCCSync.syncNow()')['ok']
 assert h.evaluate('events')==['item','item','manifest']
 print('PASS denied item, deferred manifest, successful retry without orphan scan')
 b.close()
