"""Run from gcc with the EF11 emulator and SDK setup."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import os, json, urllib.request, mimetypes

sdk = Path(os.environ["D2_SDK"])


def handler(r):
    u = r.request.url
    if u.startswith("http://127.0.0.1:8242/"):
        return r.continue_()
    if not u.startswith("http://127.0.0.1:8070/"):
        return r.abort()
    f = Path(u.split("127.0.0.1:8070/")[1].split("?")[0])
    if f.resolve().is_relative_to(Path.cwd()) and f.is_file():
        return r.fulfill(
            body=f.read_bytes(),
            content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream",
        )
    return r.fulfill(status=404, body="")


def device(browser, uid, campaign="demo"):
    p=browser.new_context().new_page()
    p.route("**/*",handler)
    p.on("console",lambda m:print(uid, len(browser.contexts), m.text[:160]) if m.text.startswith(("Effects ","Private effects")) else None)
    p.goto("http://127.0.0.1:8070/gcc-data.js?campaign="+campaign+"&pc=A")
    p.set_content('<!doctype html><title>Effect handoff</title>')
    for file in ["app","firestore"]:
        p.add_script_tag(path=str(sdk/(file+".js")))
    for file in ["adnd-where","adnd-party","gcc-travel-save","gcc-time","gcc-effects",
                 "gcc-character-spells","gcc-effect-sync","gcc-party-effects"]:
        p.add_script_tag(path=file+".js")
    p.evaluate("""async uid=>{
      firebase.initializeApp({projectId:'demo-d2'});
      window.db=firebase.firestore();db.settings({experimentalForceLongPolling:true});
      db.useEmulator('127.0.0.1',8242,{mockUserToken:{sub:uid}});
      ADNDParty.useDb(db,uid);
      window.S=GHEffectSync;window.E=GHEffects;
      window.path='users/alice/data/osric-effects/timelines/'+encodeURIComponent(JSON.stringify(['demo','A']));
      window.read=()=>db.runTransaction(async tx=>(await tx.get(db.doc(path))).data());
      window.openFx=()=>S.open(['A']);
      window.addFx=(duration=60)=>E.create('A',{type:'spell_bless',sourceId:'private-caster',
        duration,data:{scope:'character-spells:A',key:'bless',source:'private-note'}});
      await openFx();
    }""",uid)
    return p

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['D2_CHROMIUM'],args=['--no-proxy-server'])
    # Warm up the emulator rules compiler before measuring a normal handoff.
    try:
        urllib.request.urlopen("http://127.0.0.1:8242/v1/projects/demo-d2/databases/(default)/documents/users/warm/data/empty")
    except urllib.error.HTTPError as e:
        assert e.code in (403,404)
    a=device(browser,'alice')
    a.wait_for_function("S.status('A')==='Effects synced'",timeout=45000)
    fid=a.evaluate("""async()=>{
      const f=addFx();E.suppress('A',f.id);
      if(!await S.flush('A'))throw Error(S.status('A'));
      return f.id;
    }""")
    b=device(browser,'alice')
    assert b.evaluate("E.list('A')[0].id")==fid
    assert b.evaluate("E.list('A')[0].status")=='suppressed'
    assert b.evaluate("""async()=>{
      const sheet={};
      GHCharacterSpells.sync(sheet,'A','A',GHTime.latest(['A']),'restore');
      if(!sheet.fx[0].off)return false;
      E.resume('A',sheet.fx[0].spellFx.id);
      GHTime.sync(['A'],GHTime.startAbs+2);
      return S.flush('A');
    }""")
    a.wait_for_function("S.status('A').includes('conflict')")
    assert not a.evaluate("async()=>{addFx();return S.flush('A')}")
    assert b.evaluate("async()=>JSON.parse((await read()).payload).records.length")==1
    print('PASS separate profiles, identity, suppression, sheet restoration and stale writer')
    assert b.evaluate("""async()=>{
      GHTime.sync(['A'],GHTime.startAbs+6);
      return await S.flush('A')&&E.list('A').length===0;
    }""")
    fresh=device(browser,'alice')
    assert fresh.evaluate("E.list('A',{history:true})[0].status")=='expired'
    assert fresh.evaluate("GHTime.latest(['A'])===GHTime.startAbs+6")
    other=device(browser,'bob')
    assert other.evaluate("E.list('A').length")==0
    assert other.evaluate("async()=>{try{await read();return false}catch(e){return e.code==='permission-denied'}}")
    elsewhere=device(browser,'alice','second')
    assert elsewhere.evaluate("E.list('A',{history:true}).length")==0
    print('PASS expiry receipt, clock, account privacy and campaign isolation')
    assert fresh.evaluate("""async()=>{
      const g=addFx(600);
      E.update('A',g.id,{data:{...g.data,source:'X'.repeat(250000)}});
      if(!await S.flush('A'))throw Error(S.status('A'));
      const doc=await read();
      return doc.parts===2&&doc.payload==='';
    }""")
    final=device(browser,'alice')
    assert final.evaluate("E.list('A')[0].data.source.length")==250000
    assert final.evaluate("""async()=>{
      const f=E.list('A')[0];
      E.update('A',f.id,{data:{...f.data,source:'short'}});
      return await S.flush('A')&&!(await db.doc(path+'/parts/0').get()).exists;
    }""")
    print('PASS multipart history and cleanup')
    assert final.evaluate("""async()=>{
      for(let n=0;n<42;n++){const f=addFx(20);E.remove('A',f.id,'ended '+n)}
      if(!await S.flush('A'))return false;
      const head=await read();
      if(head.version!==2||head.pages.length!==1||JSON.parse(head.payload).archive)return false;
      const page=head.pages[0].id;
      E.suppress('A',E.list('A')[0].id);
      return await S.flush('A')&&(await read()).pages[0].id===page;
    }""")
    recovered=device(browser,'alice')
    assert recovered.evaluate("""()=>{
      const rows=E.list('A',{history:true});
      return rows.length===44&&rows[0].status==='expired'&&E.list('A')[0].status==='suppressed'
        &&rows.filter(e=>e.endReason?.startsWith('ended ')).length===42
    }""")
    assert other.evaluate("""async()=>{
      try{await db.doc(path+'/archive/hidden-0').get({source:'server'});return false}
      catch(e){return e.code==='permission-denied'}
    }""")
    print('PASS unchanged archive page, private cross-device history and suppression')
    for p in [a,b,fresh,other,elsewhere,final,recovered]:
        p.evaluate("async()=>{S.stop();await db.terminate()}")
        p.unroute_all(behavior='wait')
    browser.close()
