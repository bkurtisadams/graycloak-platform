"""Isolated recovery tests. Run with Python Playwright and Chromium."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 def page(uid='A',ctx=None):
  ctx=ctx or b.new_context()
  p=ctx.new_page();p.set_default_timeout(4000)
  p.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<body></body>'))
  p.goto('http://localhost/')
  p.evaluate("""uid=>{window.ADNDWhere={pc:null,camp:()=>null};window.GCCAuth={getUser:()=>({uid,email:'tester'}),onAuthChange(){}};
    if(!localStorage['gcc-sync-last-uid'])localStorage['gcc-sync-last-uid']=uid}""",uid)
  for f in ['gcc-sync.js','gcc-recovery.js','gcc-travel-save.js','gcc-travel-storage.js']:
   p.add_script_tag(path=str(root/f))
  p.evaluate('GHSave.ready')
  return p
 def rejected(p,fn,arg=None):
  assert p.evaluate('async b=>{try{await '+fn+';return false}catch(e){return true}}',arg)
 a=page()
 a.evaluate("""async()=>{
   localStorage['gcc-retinue-Val']='{"members":[1]}';
   localStorage['gcc-ride:A:Val']='hippogriff';
   localStorage['gcc-directory:["A","C"]']='folders';
   localStorage['gcc-directory:["B","C"]']='private';
   localStorage['gcc-acct-B::gcc-campaigns']='secret';
   localStorage['gcc-paths-roads-deleted']='old roads';
   localStorage['graycloak-traveller-document-registry-v1']='traveller';
   localStorage['gcc-add1e-chars']='[{"name":"Val"}]';
   await GHTravelStorage.update('outbox:["A","C","Val"]',()=>({pending:{id:'queued'}}));
   await GHTravelStorage.update('outbox:["B","C","Val"]',()=>({pending:{id:'secret'}}));
   await GHTravelStorage.update('gh-journey-last:C:Val',()=>({name:'Moathouse'}));
   await GCCRecovery.pack(true);
   for(const [db,store,k,v] of [['gcc-character-maps','books','["C","Val"]',{data:{hex:1},queue:[1]}],
    ['gcc-images','images',null,{key:'portrait',data:'face'}],['gcc-geography','map','paths',{road:1}],['gcc-subhex','overrides','-171,67',{_dirtyAt:41,terrain:'hills'}],
    ['gcc-osric-travel-overflow','overflow','gh-journey-active:C:Val',{base:null,value:'flight',rev:'orig'}]]){
      await new Promise((ok,no)=>{const r=indexedDB.open(db);r.onsuccess=()=>{
        const tx=r.result.transaction(store,'readwrite'),s=tx.objectStore(store);
        if(k)s.put(v,k);else s.put(v);
        tx.oncomplete=()=>{r.result.close();ok()};tx.onabort=no}});
   }
 }""")
 data=a.evaluate('GCCRecovery.pack()')
 assert 'private' not in str(data) and 'secret' not in str(data) and 'traveller' not in str(data['data'])
 maps=a.evaluate('GCCRecovery.pack(true)')
 assert 'hills' in str(maps) and 'old roads' in str(maps) and 'traveller' not in str(maps['data'])
 all_data=a.evaluate('GCCRecovery.pack(true,true)')
 assert 'traveller' in str(all_data) and 'secret' not in str(all_data)
 a.evaluate('GCCRecovery.open()')
 a.wait_for_function("document.querySelector('output').textContent.includes('knowledge')")
 with a.expect_download() as info:a.locator('button.primary').click()
 assert json.load(open(info.value.path()))['data']==data['data']
 print('PASS export UI, private scope and shared opt-in')
 c=page()
 c.evaluate('bundle=>GCCRecovery.restore(bundle)',all_data)
 assert c.evaluate('GCCRecovery.pack(true,true)')['data']==all_data['data']
 d=page(ctx=c.context)
 assert d.evaluate("GHSave.getItem('gh-journey-active:C:Val')")=='flight'
 print('PASS fresh-profile restore, reload and exact records')
 rejected(page('B'),'GCCRecovery.restore(b)',data)
 rejected(c,'GCCRecovery.restore(b)',dict(data,checksum='bad'))
 print('PASS rejected foreign and damaged files')
 f=page()
 f.evaluate("""()=>{localStorage['gcc-add1e-chars']='original';const save=Storage.prototype.setItem;
 Storage.prototype.setItem=function(k,v){if(k==='gcc-ride:A:Val')throw Error('quota');return save.call(this,k,v)}}""")
 rejected(f,'GCCRecovery.restore(b)',data)
 assert f.evaluate("localStorage['gcc-add1e-chars']")=='original' and f.evaluate('GCCRecovery.pack()')['data']['travel']==[]
 print('PASS rollback on failed restore')
 assert a.evaluate("GCCSync._switchAccount('B')")
 e=page('B',a.context)
 assert 'Val' not in str(e.evaluate('GCCRecovery.pack()'))
 e.evaluate("localStorage['gcc-retinue-Val']='B record'")
 assert e.evaluate("GCCSync._switchAccount('A')")
 g=page('A',a.context)
 assert g.evaluate('GCCRecovery.pack()')['data']==data['data']
 print('PASS switch A to B to A, including private IndexedDB')
 g.evaluate("""()=>{const save=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
 if(v==='B record')throw Error('quota');return save.call(this,k,v)}}""")
 rejected(g,"GCCSync._switchAccount('B')")
 assert g.evaluate('GCCRecovery.pack()')['data']==data['data']
 print('PASS quota rollback during switch')
 b.close()
