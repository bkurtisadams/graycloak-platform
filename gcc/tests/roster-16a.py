"""Offline campaign page regression test. Set CHROMIUM to use a system browser."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
def serve(route):
    url = urlparse(route.request.url)
    file = root / url.path.lstrip('/')
    if url.hostname == 'game.local' and file.is_file():
        route.fulfill(path=file)
    else:
        route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--disable-gpu'])
    page = browser.new_page()
    page.route('**/*', serve)
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto('http://game.local/index.html')
    page.evaluate("""()=>{
      const names={k:'Kris',h:'Melos',t:'Kris',m:'Maxwell',u:'Val'};
      const sheets=Object.entries(names).map(([_id,characterName])=>({_id,characterName,characterClass:'Fighter',level:'8'}));
      const chars=sheets.slice(0,3).map(c=>({_id:c._id,name:c.characterName,role:'pc',storageKey:'gcc-add1e-chars'}));
      Object.assign(chars[1],{henchman:true,henchmanOf:'k',pendingService:true,extra:'kept'});
      chars.push({_id:'missing',name:'Maxwell',storageKey:'gcc-add1e-chars'});
      localStorage.setItem('gcc-add1e-chars',JSON.stringify(sheets));
      localStorage.setItem('gcc-campaigns',JSON.stringify([{id:'A',name:'Audit',system:'add1e',characters:chars,sessions:[]}]));
    }""")
    mocks="""()=>{
      GCCAuth.getUser=()=>({uid:'gm'});
      GCCInvite.getPlayers=async()=>['k','m'].map(charId=>({charId,uid:charId,listKey:'gcc-add1e-chars',displayName:'Player '+charId}));
      GCCInvite.getPlayerCharacterWithFallback=async(cp,uid,key,id)=>GCC.load(key).find(c=>c._id===id);
      ADNDHenchmen.all=async()=>[];
      window.messages=[];
      GCCDialog.alert=async(...args)=>messages.push(args);
      GCCDialog.confirm=async()=>true;
    }"""
    page.evaluate(mocks)
    page.evaluate("openCharsModal('A')")
    page.wait_for_function("charsPlayerAssigned.length===2")
    assert page.locator('.cp-del-btn').count()==0
    page.locator('[data-cp-idx="4"]').click()
    page.click('#cf-save')
    page.wait_for_function("!charsModal.classList.contains('open')")
    assert page.evaluate("""()=>{
      const rows=GCC.getCampaign('A').characters,h=rows.find(x=>x._id==='h');
      return rows.map(x=>x._id).join(',')==='k,h,t,missing,u'&&h.henchmanOf==='k'&&h.pendingService&&h.extra==='kept';
    }""")
    page.evaluate("openCharsModal('A')")
    page.locator('[data-cp-idx="1"]').click()
    page.click('#cf-save')
    page.wait_for_function('messages.length>0')
    assert page.evaluate("GCC.getCampaign('A').characters.length===5")
    page.goto('http://game.local/campaign-detail.html?id=A')
    page.wait_for_selector('#roster-grid',state='attached')
    page.evaluate(mocks)
    page.evaluate("loadPlayerChars()")
    assert page.evaluate("""()=>document.querySelector('[data-tab=party]').textContent==='PARTY (6)'&&
      document.querySelector('#roster-count').textContent==='6'&&
      document.querySelectorAll('#roster-grid .entity-card:not([data-replaced])').length===6""")
    assert page.locator('[data-char-id=missing]').get_attribute('data-view-href') is None
    assert 'Sheet unavailable' in page.locator('[data-char-id=missing]').text_content()
    page.evaluate("async()=>{GCCInvite.getPlayerCharacterWithFallback=async()=>null;await loadPlayerChars()}")
    assert page.evaluate("""()=>!!document.querySelector('[data-char-id=k]:not([data-replaced]) [data-char-del]')""")
    page.evaluate("async()=>{GCCInvite.getPlayers=async()=>[];await loadPlayerChars();await deleteCharFromCampaign('k')}")
    assert page.evaluate("messages.length===1&&GCC.getCampaign('A').characters.length===5")
    page.evaluate("async()=>{ADNDHenchmen.all=async()=>{throw Error('offline')};await deleteCharFromCampaign('t')}")
    assert page.evaluate("messages.length===2&&GCC.getCampaign('A').characters.length===5")
    page.evaluate("ADNDHenchmen.all=async()=>[]")
    page.evaluate("deleteCharFromCampaign('t')")
    assert page.evaluate("""()=>{const c=GCC.getCampaign('A');return c.characters.length===4&&
      c.characters.some(r=>r._id==='k')&&c.deletedCharacters.some(r=>r._id==='t')}""")
    assert not errors, errors
    browser.close()
    print('Roster editor, player assignments, counts and removal passed')
