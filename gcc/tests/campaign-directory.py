"""Offline campaign browser test. CHROMIUM can specify a browser binary."""
from pathlib import Path
from urllib.parse import urlparse
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
def serve(route):
    u=urlparse(route.request.url)
    f=root/u.path.lstrip('/')
    if u.hostname=='game.local' and f.is_file():route.fulfill(path=f)
    else:route.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu'])
    p=b.new_page(viewport={'width':1250,'height':910})
    p.set_default_timeout(3500)
    p.route('**/*',serve)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://game.local/index.html')
    p.evaluate("""()=>{
      const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
      const data=[['Kris','Fighter','10',68,70,-3],['Melos','Fighter','8',0,59,-3],
        ['Throvalsa','Cleric','8',50,50,0],['Maxwell','Cleric / Fighter','9/9',83,83,-4],
        ['Val','Magic-User / Thief','8/8',26,36,3],['Ousseawin','Cleric','8',37,37,0],['Torvald','Ranger','4',24,24,4]];
      const sheets=data.map(([characterName,characterClass,level,hpCurrent,hpMax,ac],i)=>({
        _id:'c'+i,characterName,characterClass,level,hpCurrent,hpMax,ac,race:['Human','Human','Half Elf','Dwarf','Elf','Half Elf','Human'][i]}));
      const rows=sheets.map((c,i)=>({_id:c._id,name:c.characterName,storageKey:'gcc-add1e-chars',role:i===6?'npc':'pc',reserve:i===3,
        ...([1,2,5].includes(i)?{henchman:true,henchmanOf:i===5?'c4':'c0'}:{})}));
      save('gcc-add1e-chars',sheets);
      save('gcc-campaigns',[{id:'A',name:'Greyhawk',system:'add1e',characters:rows,sessions:[]},{id:'B',name:'Other',system:'mp',characters:[],sessions:[]}]);
      save('gcc-retinue-c4',{mounts:[{id:'a',name:'Hippogriff',hp:22,hpMax:22},{id:'b',ownerId:'c5',name:'Hippogriff',hp:19,hpMax:23}]});
      save('gcc-creatures:'+JSON.stringify([null,'A']),[{id:'x',name:'Grey Wolf',bookId:'wolf',hp:14,hpMax:14}]);
    }""")
    p.goto('http://game.local/campaign-detail.html?id=A&tab=actors')
    p.wait_for_selector('#actor-directory[data-ready]')
    rows=p.locator('.cad-row')
    assert rows.count()==10
    assert p.locator('[data-char-id=c1] .cad-hp').inner_text()=='0/59'
    assert 'id=c0' in p.locator('[data-char-id=c0] a.cad-name').get_attribute('href')
    def capture(name):
        if os.getenv('PREVIEW'):p.locator('#actor-directory').screenshot(path='/tmp/'+name+'.png')
    capture('desktop16')
    p.get_by_label('Collapse Val',exact=True).click()
    assert rows.count()==7
    q=p.get_by_label('Search actors')
    q.fill('Ousseawin')
    assert p.locator('[data-char-id=c5]').is_visible()
    q.fill('')
    assert rows.count()==7
    p.select_option('[data-group]','flat')
    p.select_option('[data-kind]','Mount')
    assert rows.count()==2
    p.click('[data-reset]')
    p.select_option('[data-status]','Inactive')
    assert rows.count()==1
    p.click('[data-reset]')
    p.select_option('[data-group]','group')
    p.get_by_label('Expand Val',exact=True).click()
    p.set_viewport_size({'width':390,'height':844})
    capture('phone16')
    assert p.evaluate("""()=>[...document.querySelectorAll('.cad-row,#actor-directory')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
    p.get_by_label('Actions for Kris').click()
    assert p.locator('.cad-menu:popover-open').is_visible()
    p.click('[data-char-reserve=c0]')
    p.wait_for_selector('[data-char-id=c0] [data-status=Inactive]')
    p.get_by_label('Actions for Torvald').click()
    p.click('[data-char-hench=c6]')
    p.wait_for_selector('dialog [aria-label=Serves]')
    p.click('dialog button:text-is("Cancel")')
    p.click('[data-create]')
    assert 'createActor=npc' in p.locator('dialog a').last.get_attribute('href')
    p.click('dialog button:text-is("Close")')
    p.evaluate("""async()=>{_isPlayerMode=true;_sharedCamp=GCC.getCampaign('A');await render()}""")
    p.wait_for_selector('#actor-directory[data-ready]')
    assert not p.locator('[data-create],.cad-more,#check-actors,[data-actor-kind=Mount]').count()
    p.goto('http://game.local/campaign-detail.html?id=B&tab=party')
    p.wait_for_selector('[data-panel=party].active')
    assert not p.locator('#actor-directory').count()
    assert not errors,errors
    print('Grouping, filters, nested mounts, HP, menus, phone layout and player mode passed')
    b.close()
