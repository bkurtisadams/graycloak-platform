"""D12.5 Moathouse, editor, spell preparation and shared combat test. Same fresh demo-d2 emulator and SDK setup as shared_dungeon.py.
Run from gcc. Authentication is mocked and user-list cloud sync disabled. Uses live dice.
--ranger starts at the cellar approach with a level 1 ranger.
--first runs two level 1 fighters against the courtyard frogs.
Add --sighting to --ranger or --first for a longbow opening with a hired soldier.
Use --even with --ranger --sighting to fix only the opening surprise dice at 6.
Use --stealth in place of --sighting to approach the courtyard quietly.
Add --company for orders and a full shared frog encounter.
Either outcome is valid. The tests check the HUD during combat.
"""

from pathlib import Path
import os, sys, threading, json, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

company = "--company" in sys.argv
stealth = company or "--stealth" in sys.argv
sighting = stealth or "--sighting" in sys.argv
editor = "--editor" in sys.argv
solo = "--ranger" in sys.argv
first = solo or "--first" in sys.argv
martial = first or "--martial" in sys.argv
sdk = Path(os.environ["D2_SDK"])
base = "http://127.0.0.1:8061/"


class Serve(SimpleHTTPRequestHandler):
    def copyfile(self, *args):
        try:
            super().copyfile(*args)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def log_message(self, *a):
        pass

    def do_GET(self):
        f = self.path.split("?")[0]
        if f not in ["/gcc-auth.js", "/gcc-sync.js"]:
            return super().do_GET()
        self.send_response(200)
        self.send_header("Content-Type", "application/javascript")
        self.end_headers()
        if f == "/gcc-sync.js":
            return
        self.wfile.write(
            (sdk / "app.js").read_bytes()
            + b"\n;"
            + (sdk / "firestore.js").read_bytes()
            + b"\n;"
            + b"""
  const userMock={uid:window.name,email:window.name+'@example.invalid',displayName:window.name};
  let signedIn=null;const GCCAuth={getUser:()=>signedIn,onAuthChange(fn){if(signedIn)fn(signedIn);else setTimeout(()=>fn(signedIn=userMock),100)},isConfigured:()=>true};
  firebase.initializeApp({projectId:'demo-d2'});window.db=firebase.firestore();db.settings({experimentalForceLongPolling:true});db.useEmulator('127.0.0.1',8242,{mockUserToken:{sub:window.name}});
  window.addEventListener('DOMContentLoaded',()=>setTimeout(()=>window.dispatchEvent(new Event('gcc-sync-ready')),300));
  """
        )


def seed(suffix, fields):
    url = "http://127.0.0.1:8242/v1/projects/demo-d2/databases/(default)/documents/campaigns/demo"
    req = urllib.request.Request(
        url + suffix,
        method="PATCH",
        headers={"Authorization": "Bearer owner", "Content-Type": "application/json"},
        data=json.dumps(
            {"fields": {k: {"stringValue": v} for k, v in fields.items()}}
        ).encode(),
    )
    assert urllib.request.urlopen(req).status == 200


def profile(uid):
    p = b.new_context(viewport={"width": 1450, "height": 980}).new_page()
    p.add_init_script("window.name='" + uid + "'")
    if first:
        p.add_init_script("""
        window.cues=[];window.plays=[];
        new MutationObserver(records=>{
          for(const rec of records)for(const tag of rec.addedNodes)
            if(tag.classList?.contains('combat-impact'))cues.push(tag.textContent);
        }).observe(document,{childList:true,subtree:true});
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
          const value=start.apply(this,args);
          plays.push([this.buffer.duration,this.context.state]);return value;
        };
        """)
    p.set_default_timeout(30000)
    p.on("pageerror", lambda e: print("PAGE ERR", e.stack[:270]))
    p.on("dialog", lambda d: d.accept())
    p.on("console", lambda m: print(m.text[:165]) if m.type == "warning" else None)
    return p


server = ThreadingHTTPServer(("127.0.0.1", 8061), Serve)
threading.Thread(target=server.serve_forever, daemon=True).start()
seed(
    "", {"ownerUid": "fresh" if editor else "gm", "name": "Greyhawk", "system": "add1e"}
)
seed("/players/fresh", {"charId": "Nera"})
seed("/players/bob", {"charId": "Bryn"})
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.environ.get("D2_CHROMIUM"),
        args=[
            "--no-proxy-server",
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        ],
    )
    f = profile("fresh")
    try:
        cid = "Nera"

        def click(p, k):
            p.locator("#d2 [data-d2=" + k + "]:enabled").first.click()

        def status(p):
            return (
                p.inner_text("#d2 aside")[:450]
                if p.locator("#d2 aside").count()
                else p.inner_text("body")[-290:]
            )

        h = profile("bob")
        for p, pc, cls in [(f, "Nera", "Magic-User"), (h, "Bryn", "Cleric")]:
            p.goto(
                base + "adnd-game.html?campaign=demo",
                wait_until="domcontentloaded",
            )
            p.wait_for_function(
                "id=>!!window.GraycloakOSRIC3&&!!SPB&&joinedId()===id", arg=pc
            )
            if martial:
                p.evaluate(
                    """async ([id,first,solo,sighting,company])=>{
                const bow=id==='Bryn'||sighting;const ranger=solo||sighting&&id==='Nera';
                const c={_id:id,_system:'add1e',characterName:id,race:'human',characterClass:'Fighter',level:'9',alignment:'Neutral',moveBase:'12"',hpMax:62,hpCurrent:bow?62:42,str:18,int:12,wis:12,dex:17,con:16,cha:12,ac:5,acBase:5,acDexAdj:0,proficiencies:['Spear','Long Bow'],items:bow?[{name:'Arrows',qty:24,notes:'ammo',_id:'arrows'}]:[{name:'Torch',qty:1,_id:'torch'},{name:'Potion of Extra Healing',qty:1,_id:'bottle'}],weapons:[{name:bow?'Long Bow':'Spear'},{name:'Long Sword'}],wealthGP:30};
                if(first)Object.assign(c,{level:'1',characterClass:ranger?'Ranger':'Fighter',alignment:ranger?'Neutral Good':'Neutral',wis:14,int:14,str:16,con:15,dex:15,hpMax:ranger?14:10,hpCurrent:ranger?14:10,proficiencies:['Spear','Long Sword','Long Bow']});
                if(first){c.armorWorn='Chain Mail';c.items.push({_id:'chain',name:'Chain Mail',qty:1,notes:'armor',worn:true,weight:300});}
                if(solo&&!sighting)c.weapons=[{name:'Long Sword'}];
                saveChar(c);await enterWorld(id);await loadScene('moathouse');
                if(sighting&&ranger){
                  RET.members.push({kind:'soldier',type:company?'bowman_long':Object.keys(R9.SOLDIERS)[0],ammo:12,id:'al',name:'Al',hp:6,hpMax:6,ac:5,move:90,x:20.5,y:37.5});
                  saveRet();if(!party().some(m=>m.id==='al'))throw Error('Hireling missing');
                  if(solo&&company)setOrder(party().find(m=>m.id==='al'),'shoot');
                }else if(company){
                  RET.members.push({kind:'soldier',type:Object.keys(R9.SOLDIERS)[0],id:'al',name:'Gus',hp:6,hpMax:6,ac:5,move:90,x:21.5,y:38.5});
                  saveRet();
                }
                }""",
                    [pc,first,solo,sighting,company],
                )
                if solo:
                    p.mouse.click(2, 2)
                    p.set_viewport_size({"width":1280,"height":800})
                    if sighting:
                        p.evaluate("""()=>{
                          Object.assign(tok,{x:20.5,y:36.5});visCache=null;closeWin();follow=true;hud();draw();
                        }""")
                        if stealth:
                            p.click('#sneak',timeout=4000)
                            print('solo sneak',p.evaluate('[sneaking,sneakOdds()]'))
                            assert p.evaluate('sneaking&&walkTo(20.5,35.5)')
                            p.wait_for_function('!path.length',timeout=5000)
                            p.wait_for_timeout(400)
                            print('scout',p.evaluate('[tok.x,tok.y,FOES[0].sense,CB?.phase]'))
                            assert p.evaluate('!CB&&FOES[0].sense.checks.length===1')
                        p.evaluate("""()=>{
                          const f=FOES.find(f=>f.gid==='frogs'&&f.x===16.5);
                          if(!canSee(f.x,f.y))throw Error('Frog not visible');
                          window.beforeShot=[f.x,f.y,f.hp];window.frog=f;
                          const [x,y]=w2s(f.x,f.y),r=cv.getBoundingClientRect();
                          cv.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+x,clientY:r.top+y}));
                        }""")
                        print("sighting",p.inner_text('#sighting'))
                        if stealth:
                            assert p.evaluate('sighted.sense.checks.length===1')
                            assert any(x in p.inner_text('#sighting') for x in ('Suspicious','approach concealed'))
                        assert p.evaluate("!CB&&sighted===frog&&ammoCount(curWeapon().ammo)===24")
                        p.evaluate('''()=>{
                          const m=party().find(m=>m.id==='al');
                          const [ax,ay]=cellOf(ME0),[bx,by]=cellOf(frog);
                          m.x=cc(Math.round((ax+bx)/2));m.y=cc(Math.round((ay+by)/2));showSighting();
                        }''')
                        print('screen',p.inner_text('#sighting'))
                        assert p.locator('#sighting [data-do=shoot]').is_disabled()
                        p.evaluate("Object.assign(party().find(m=>m.id==='al'),{x:20.5,y:37.5})")
                        p.keyboard.press('Escape')
                        assert p.evaluate("!sighted")
                        p.evaluate('HOVER=[frog.x,frog.y]')
                        p.keyboard.press('t')
                        if '--even' in sys.argv:
                            p.evaluate('''()=>{
                              const rand=Math.random;
                              Math.random=()=>CB?.phase==='start'?.99:rand();
                            }''')
                        p.click('#sighting [data-do=shoot]',timeout=3500)
                        print('opening',p.evaluate('[CB?.phase,CB?.sur,CB?.allies.map(m=>m.name),beforeShot,[frog.x,frog.y,frog.hp]]'))
                        assert p.evaluate("CB.allies.some(m=>m.id==='al')&&CB.tg[fk(ME0)]===frog")
                        for i in range(12):
                            p.wait_for_function("!CB||['declare','pc'].includes(CB.phase)",timeout=12000)
                            p.wait_for_timeout(160)
                            phase=p.evaluate('CB?.phase')
                            if phase=='declare':
                                if p.evaluate('wEngaged(ME0).length>0'):
                                    assert 'closed to melee' in p.inner_text('#decl')
                                    assert '--even' not in sys.argv
                                    print('PASS surprise closed the distance before declaration')
                                    sys.exit(0)
                                assert p.input_value('[data-dk="0"]')=='missile'
                                p.click('#decl-go',timeout=2500)
                            elif phase=='pc':
                                print('aim',p.inner_text('#combat-hud'))
                                p.click('#abar [data-cact=attack]',timeout=3000)
                                p.wait_for_timeout(500)
                                print('result',p.evaluate('[ammoCount(curWeapon().ammo),frog.hp,cues,curHp()]'))
                                assert p.evaluate('ammoCount(curWeapon().ammo)<24')
                                if company:break
                                sys.exit(0)
                        else:raise AssertionError("No shot")
                    else:
                        p.evaluate("""async()=>{
                      await loadScene('moathouse','dungeon');
                      Object.assign(tok,{x:28.5,y:14.5});
                      draw();toggleTorch();if(!CB)startCombat(grp('zombies'));
                      if(!torchLit||CB.group.id!=='zombies'||CB.foes.length!==2)throw Error('Cellar setup failed');
                    }""")
                    print('Level 1 ranger vs',p.evaluate('CB?.foes.map(f=>f.name)'))
                    for i in range(80):
                        p.wait_for_function("!CB||['declare','pc'].includes(CB.phase)", timeout=12000)
                        p.wait_for_timeout(160)
                        phase=p.evaluate("CB?.phase")
                        if not phase:
                            assert not p.locator("#combat-hud").count()
                            p.wait_for_timeout(850)
                            print("solo feedback",p.evaluate("[cues,plays]"))
                            assert p.evaluate("cues.length>0")
                            if company:
                                print("solo hireling",p.evaluate("party().map(a=>[a.name,aHp(a),a.ammo])"))
                            print("solo finish",p.evaluate("[curHp(),document.querySelector('#combat-result')?.innerText]"))
                            sys.exit(0)
                        if phase not in ['declare','pc']:continue
                        hud=p.locator('#combat-hud')
                        print('solo',phase,hud.inner_text())
                        assert hud.is_visible() and p.evaluate("""$('combat-hud').innerText.includes('HP '+curHp()+' / '+CUR.hpMax)&&$('combat-hud').innerText.includes(CB.inSurprise?'Surprise':'Round '+CB.round)""")
                        if phase=='declare':
                            opts=p.locator('[data-dk="0"] option:enabled').evaluate_all('xs=>xs.map(x=>x.value)')
                            print('choices',opts)
                            if company and p.evaluate('curWeapon().ranged'):
                                p.select_option('[data-dw="0"]','1')
                            for k in ['charge','attack','close','move']:
                                if k in opts:
                                    p.select_option('[data-dk="0"]',k)
                                    break
                            p.click('#decl-go',timeout=2500)
                        else:
                            attack=p.locator('#abar [data-cact=attack]')
                            assert attack.is_visible()
                            if not p.evaluate('CB.target&&fighting(CB.target)'):
                                p.evaluate("markFoe(nearestFoe())")
                            if attack.is_enabled():
                                attack.click(timeout=3000)
                            else:
                                p.click('#abar [data-cact=end]',timeout=3000)
                        p.wait_for_timeout(350)
                    raise AssertionError("solo combat stalled")
                continue
            p.evaluate(
                """async([id,cls])=>{
              const mu=id==='Nera',book=["Tenser's Floating Disc","Magic Missile","Read Magic","Shield","Sleep"];
              const c={_id:id,_system:'add1e',characterName:id,race:'human',characterClass:cls,level:id==='Nera'?'12':'8',alignment:'Neutral',moveBase:'12"',hpMax:24,hpCurrent:mu?14:24,str:15,int:17,wis:16,dex:15,con:14,cha:11,ac:8,acBase:8,acDexAdj:0,proficiencies:['Dagger','Mace'],items:[],weapons:[{name:mu?'Dagger':'Mace'}],wealthGP:30,_bookInit:true,canPrepare:true,spells:mu?book.map(name=>({name,cls:'magic-user',level:1,qty:0,cast:0,memorized:false})):[]};
              if(mu)c._spellPlan=[{name:book[0],cls:'magic-user',level:1,qty:1}];
              saveChar(c);await enterWorld(id);spellsWin('pc')
            }""",
                [pc, cls],
            )
            p.click("#sp-choose")
            if p == f:
                disc = p.locator('[data-edit=Add][data-name*="Floating"]')
                assert disc.is_disabled() and "reference-only" in p.inner_text(
                    "#sp-prep"
                )
                disc.evaluate("el=>{el.disabled=false;el.click()}")
                assert (
                    p.locator("#sp-done").is_disabled()
                    and not p.locator("[data-edit=Remove]").count()
                )
                assert p.locator("[data-edit=Add][data-name=Shield]").is_enabled()
                print("PASS unsupported plan, empty draft and forced click")
            p.check("#sp-shared")
            if p == f:
                assert p.locator("[data-edit=Add][data-name=Shield]").is_enabled()
            choices = (
                ["Magic Missile", "Magic Missile", "Shield", "Sleep"]
                if p == f
                else [
                    "Cure Light Wounds",
                    "Cure Light Wounds",
                    "Bless",
                    "Protection from Evil",
                    "Hold Person",
                ]
            )
            if p == f:
                choices += ["Magic Missile"]
            for choice in choices:
                if choice == "Hold Person":
                    p.click('[data-lv="1"]')
                print("preparing", choice)
                p.locator('[data-edit=Add][data-name="' + choice + '" i]').first.click(
                    timeout=3000
                )
            p.click("#sp-done")
            assert p.evaluate("!CUR.canPrepare")
            print("PASS preparation", pc, choice)
            p.evaluate("async()=>{closeWin();await loadScene('moathouse')}")
        if editor:
            f.evaluate("localStorage.setItem(GM_KEY,'1');gmWin('world')")
            f.click("#gm-dungeon-editor")
            f.wait_for_selector("#de-floor")

            def command(name):
                f.click('#d10 [data-cmd="' + name + '"]', timeout=5500)

            def point(x, y):
                r = f.locator("#d10 canvas").bounding_box()
                f.mouse.click(
                    r["x"] + x * r["width"] / 52, r["y"] + y * r["height"] / 42
                )

            print("editor", f.inner_text("#de-msg"))
            f.select_option("#de-site", "abbey")
            f.wait_for_function(
                "document.querySelector('#de-floor').value==='abbey' && document.querySelector('#d10 canvas').width===1008"
            )
            command("check")
            assert "1 error" in f.inner_text("#de-msg")
            command("pick-1")
            command("move")
            r = f.locator("#d10 canvas").bounding_box()
            f.mouse.click(
                r["x"] + 15.5 * r["width"] / 28, r["y"] + 7.5 * r["height"] / 38
            )
            command("check")
            assert "0 errors" in f.inner_text("#de-msg")
            print("PASS Abbey placement warning and correction")
            f.select_option("#de-site", "moathouse")
            f.wait_for_function(
                "document.querySelector('#de-floor').value==='1st-floor' && document.querySelector('#d10 canvas').width===1872"
            )
            command("note")
            point(18.5, 36.5)
            f.fill("#d10 textarea", "private note")
            f.press("#d10 textarea", "Tab")
            f.select_option("#de-floor", "2nd-floor")
            command("monster")
            point(20.5, 8.5)
            command("undo")
            command("redo")
            f.select_option("#de-floor", "1st-floor")
            command("pick-0")
            f.fill("[data-field=intro]", "A ripple breaks the surface of the moat.")
            f.press("[data-field=intro]", "Tab")
            command("save")
            command("exit")
            f.evaluate("gmWin('world')")
            f.click("#gm-dungeon-editor")
            f.wait_for_selector("#de-floor")
            command("pick-0")
            assert "ripple" in f.input_value("[data-field=intro]")
            command("test")
            point(20.5, 36.5)
            print("walk", f.inner_text("#de-msg"))
            assert "Moved" in f.inner_text("#de-msg")
            command("test")
            command("check")
            print("validation", f.inner_text("#de-msg"))
            command("publish")
            f.wait_for_function(
                "document.querySelector('#de-msg').innerText.includes('Published v1')"
            )
            print("result", f.inner_text("#de-msg"))
            assert "Published v1" in f.inner_text("#de-msg")
            f.locator("#d10 summary").click()
            command("loadVersion")
            f.wait_for_function(
                "document.querySelector('#de-msg').innerText.includes('Draft saved')"
            )
            print("PASS immutable history reload")
            command("exit")
            assert h.evaluate(
                """async()=>{const ref=db.doc('campaigns/demo/dungeonEditions/moathouse'),x=(await ref.get()).data();
            if(x.payload.includes('private note'))return false;
            try{await ref.set({...x,revision:2,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});return false}catch(e){return e.code==='permission-denied'}}"""
            )
            print(
                "PASS editor save, reopen, preview, publish, note privacy and denied player write"
            )
        for p in [f, h]:
            p.evaluate("window.A=ADNDParty")
        pid = f.evaluate("A.form('demo',CUR._id,{card:ptyCard()})")
        for p in [f, h]:
            p.evaluate("id=>window.pid=id", pid)
        f.evaluate("A.invite('demo',pid,'Bryn','bob','Bryn')")
        print(
            "joined",
            h.evaluate(
                "async()=> (await A.join('demo',pid,'Bryn',{card:ptyCard()})).roster"
            ),
        )
        for p in [f, h]:
            p.evaluate("ptyCheck()")
            p.wait_for_function("PTY.party?.roster.length===2")
            p.evaluate("ptyWin()")
            p.locator("#win [data-pty=delve]").first.click()
            p.wait_for_selector("#d2 [data-d2=join]")
            print("before join", status(p)[:215])
            if company:
                pick=p.locator('[data-d2=bring]')
                assert '✓ Bring' in pick.inner_text()
                pick.click()
                assert 'Leave behind' in pick.inner_text()
                pick.click()
            click(p, "join")
            p.wait_for_function(
                "document.querySelector('#d2 [data-d2=leave]')||document.querySelector('#d2 .d3turn strong')?.innerText.includes('error')"
            )
            print("entered", status(p))

        def state():
            return f.evaluate(
                "async()=> JSON.parse((await db.doc('campaigns/demo/parties/'+pid+'/delves/moathouse').get({source:'server'})).data().payload)"
            )

        def settle(p):
            p.wait_for_function(
                "!document.querySelector('#d2 .d3turn strong')?.innerText.includes('Waiting for the leader')"
            )
            p.wait_for_timeout(450 if first else 180)

        def move(p, x, y):
            p.evaluate(
                """([x,y])=>{const t=document.querySelector('.d2grid'),r=t.getBoundingClientRect();t.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+x*r.width/52,clientY:r.top+y*r.height/42}))}""",
                [x, y],
            )
            settle(p)

        if sighting:
            if stealth:
                click(f,'sneak')
                settle(f)
                assert state()['heroes'][0]['sneak'] and not state()['heroes'][1].get('sneak')
                print('sneaking',status(f))
            move(f,20.5,36.5)
            if stealth:
                print('checks',state()['log'][-3:])
                assert 'Move quietly' in state()['log'][-1]
                assert state()['monsters'][0]['sense']['checks'][0]['id']=='Nera'
                assert f.inner_text('#d2 aside').count('Suspicious') or 'approach concealed' in f.inner_text('#d2 aside')
            before=state()
            assert not before['battle'] and before['heroes'][0]['escort']=='Al'
            print('companions',[a['company'] for a in before['heroes']])
            assert before['heroes'][0]['company'][0]['name']=='Al'
            if company:
                assert len(f.locator('.d2token.companion').all())==2
                assert h.locator('.d125').inner_text().startswith('Companions')
                h.locator('[data-d2=command]',has_text='Guard Nera').click(timeout=3500)
                settle(h)
                assert state()['heroes'][1]['company'][0]['target']=='Nera'
                before=state()
            token=f.locator('#d2 .d2token.foe[data-id="frogs-2"]')
            token.hover(timeout=4000)
            f.keyboard.press('t')
            assert f.locator('[data-d2=aim]').is_enabled(timeout=2500)
            click(f,'unmark')
            token.click(timeout=4000)
            print('Sighted',status(f))
            assert state()==before and not h.locator('[data-d2=aim]').count()
            assert f.locator('[data-d2=aim]').is_enabled(timeout=2500)
            if company:
                f.locator('[data-d2=command]',has_text='Attack marked').click(timeout=3500)
                settle(f)
                assert state()['heroes'][0]['company'][0]['target']=='frogs-2'
            click(f,'aim')
            settle(f)
            snapshot=lambda s:[(t['id'],t['x'],t['y'],t['hp']) for t in s['monsters']]
            assert snapshot(state())==snapshot(before)
            assert state()['monsters'][0]['sense']['state']=='Alerted'
            assert state()['battle']['openShot']=={'id':'Nera','target':'frogs-2'}
        elif martial:
            for label in ["Light torch", "Extinguish torch"]:
                f.locator("summary", has_text="Equipment and aid").click()
                f.locator("[data-d2=utility]", has_text=label).click(timeout=5000)
                settle(f)
                assert state()["heroes"][0]["lit"] == (label == "Light torch")
            print("PASS shared torch")
        if not sighting:
            move(f, 20.5, 33.5)
            print("move", state()["heroes"][0])
            if not martial:
                h.wait_for_selector("#d2 [data-d2=heal]:disabled")
                assert "Out of reach" in h.inner_text("#d2 aside")
                assert h.evaluate(
                    'memList(CUR).find(e=>nkey(e.name)==="cure light wounds").cast===0'
                )
                print("PASS distant heal disabled without spending a spell")
            move(h, 20.5, 34.5)
            if not state()["battle"]:
                move(f, 21.5, 33.5)
            print(
                "positions",
                [(x["x"], x["y"]) for x in state()["heroes"] + state()["monsters"][:3]],
                f.evaluate("ENC.groups[0]"),
            )
            if not state()["battle"]:
                move(f, 16.5, 32.5)
            if not state()["battle"]:
                move(h, 16.5, 33.5)
        print("battle", state()["battle"], status(f))
        assert state()["battle"]

        def view(p):
            return p.evaluate(
                """()=>Array.from(document.querySelectorAll('#d2 .d2line,#d2 .d2token')).map(el=>[el.title,el.innerText,el.style.left,el.style.top])"""
            )

        assert view(f) == view(h)
        if editor:
            before = state()
            assert any(
                x["floor"] == "2nd-floor" and x["x"] == 20.5 and x["y"] == 8.5
                for x in before["monsters"]
            )
            assert before["editionNumber"] == 1 and any(
                "ripple" in x for x in before["log"]
            )
            f.evaluate(
                """async()=>{const ref=db.doc('campaigns/demo/dungeonEditions/moathouse'),x=(await ref.get()).data();
                const next={revision:2,payload:x.payload.replace('ripple','wave'),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
                await db.batch().set(ref,next).set(ref.collection('history').doc('2'),next).commit()}"""
            )
            assert state() == before
            print("PASS edition 2 leaves active v1 encounter unchanged")
        print("PASS both boards and logs match at combat start")

        used = set()

        def fight(group):
            reloaded = False
            guest_baseline = 0
            for i in range(135):
                s = state()
                bt = s["battle"]
                if sighting and not company and s['heroes'][0]['kit']['shot']['count']<24:
                    print('PASS ranger shot',s['heroes'][0]['kit']['shot'],s['log'][-6:])
                    assert view(f)==view(h)
                    assert f.evaluate("ammoCount(curWeapon().ammo)")==s['heroes'][0]['kit']['shot']['count']
                    return
                if not bt:
                    break
                if first:
                    for page,hero in zip([f,h],s['heroes']):
                        hud=page.locator('#d2 .combat-readout')
                        assert hud.is_visible()
                        label=hud.inner_text()
                        print('HUD',label.replace('\n',' '))
                        assert f"HP {hero['hp']} / {hero['max']}" in label
                        assert ('Surprise' if not bt['round'] else f"Round {bt['round']}") in label
                assert bt["group"] == group
                uid = bt["queue"][0]
                p = f if uid == cid else h
                other = h if p == f else f
                stage = bt["phase"]
                print(group, bt["round"], bt["seg"], stage, uid, s["log"][-5:])
                assert view(f) == view(h)
                a = next(x for x in s["heroes"] if x["id"] == uid)
                dist = lambda x: (a["x"] - x["x"]) ** 2 + (a["y"] - x["y"]) ** 2
                foes = sorted(
                    [m for m in s["monsters"] if m["group"] == group and m["hp"]],
                    key=dist,
                )

                def select(t):
                    p.locator('#d2 aside [data-id="' + t["id"] + '"]').first.click()

                if first and stage == "act" and a["hp"] and p.locator(".combat-range").count():
                    assert not other.locator(".combat-range").count()
                    token = p.locator('#d2 .d2token.foe').first
                    token.dispatch_event("pointermove")
                    preview = p.inner_text("#d2 .combat-squares")
                    print("Hover",preview)
                    assert token.get_attribute("title").split(" · ")[0] in preview
                    assert state() == s, "preview changed the expedition"
                if sighting and stage=="act" and not bt["round"] and p.locator("[data-d2=shoot]:enabled").count():
                    click(p,"shoot")
                    settle(p)
                    continue
                if stage == "declare" and martial:
                    options = p.locator("#d8choice option").evaluate_all(
                        "xs=>xs.map(x=>x.value)"
                    )
                    choices = (
                        ["shoot", "wait"]
                        if p == h
                        else (
                            ["set", "heroic", "charge", "melee"]
                            if group == "bandits"
                            else ["charge", "heroic", "parry", "melee"]
                        )
                    )
                    key = next(
                        (
                            k
                            for k in choices
                            if k in options and (k not in used or k == "shoot")
                        ),
                        "melee",
                    )
                    if not first and p == f and "drink" not in used and "drink" in options:
                        key = "drink"
                    if (
                        p == h
                        and a["ammoSpent"].get("arrow")
                        and "equip" not in used
                        and "equip" in options
                    ):
                        key = "equip"
                    if sighting and p==f and bt["round"]==1 and (not company or (not bt["ambush"]["max"] and "shoot" in options)):
                        assert p.input_value("#d8choice")=="shoot"
                        assert p.input_value("#d8target")=="frogs-2"
                        key="shoot"
                    p.select_option("#d8choice", key)
                    if company and p==f and bt["round"]==1 and p.locator("[data-d2=command]",has_text="Attack marked").count() and p.locator("#d8target").input_value()=="frogs-2":
                        p.locator('[data-d2=command]',has_text='Attack marked').click(timeout=3500)
                        settle(p)
                        assert p.input_value("#d8choice")==key
                        assert state()['battle']['queue'][0]==uid
                    if key in ["charge", "shoot"]:
                        if key == "charge":
                            p.select_option("#d8target", foes[0]["id"])
                        p.locator("#d8alt summary").click()
                        p.select_option("#d8when", "blocked")
                        p.select_option("#d8then", "melee")
                    click(p, "plan")
                    settle(p)
                    if (
                        state()["battle"].get("phase") == "declare"
                        and state()["battle"]["queue"][0] == uid
                    ):
                        print("unavailable", status(p)[:120])
                        click(p, "ready")
                        settle(p)
                    else:
                        used.add(key)
                    continue
                if stage == "act" and p.locator("[data-d2=utility]:enabled").count():
                    btn = p.locator("[data-d2=utility]:enabled").last
                    print("utility", btn.inner_text())
                    btn.click()
                    settle(p)
                    continue
                if stage == "act" and p.locator("[data-d2=execute]:enabled").count():
                    click(p, "execute")
                    settle(p)
                    if (
                        state()["battle"]
                        and state()["battle"]["phase"] == "act"
                        and state()["battle"]["queue"][0] == uid
                        and state()["battle"]["seg"] == bt["seg"]
                        and state()["battle"]["round"] == bt["round"]
                    ):
                        click(p, "end")
                        settle(p)
                    continue
                if stage == "step":
                    assert p.locator(".d6rail [aria-current]").inner_text().split()[
                        0
                    ] == str(bt["seg"])
                    assert other.locator("[data-d2=step]").is_disabled()
                    if not reloaded and (
                        martial or bt["round"] == 0 or bt["partyCasts"] or bt["casts"]
                    ):
                        h.reload(wait_until="domcontentloaded")
                        h.wait_for_function(
                            '!!window.GraycloakOSRIC3&&!!SPB&&joinedId()==="Bryn"'
                        )
                        h.evaluate(
                            """async()=>{if(!CUR)await enterWorld('Bryn');if(SC!=='moathouse')await loadScene('moathouse');await ptyCheck();SharedDungeon.resume()}"""
                        )
                        h.wait_for_selector("#d2 .d2view")
                        assert view(h) == view(f) and state()["battle"] == bt
                        if first:
                            h.wait_for_timeout(250)
                            assert h.evaluate('cues.length===0 && plays.length===0')
                            # A reloaded browser needs a user gesture for audio.
                            await_input=h.locator('#d2 .combat-audio-hint')
                            if await_input.count():
                                await_input.click()
                                await_input.wait_for(state='detached', timeout=3000)
                            guest_baseline=state().get('impactSeq',0)
                        reloaded = True
                        print("PASS reconnect at segment", bt)
                    click(p, "step")
                elif bt["round"] == 0:
                    assert bt["ambush"]["delays"][uid] < bt["seg"]
                    assert "Surprise" in p.inner_text("#d2 .d2tools")
                    select(foes[0])
                    sleep = p.locator("[data-d2=effect]:enabled", has_text="Sleep")
                    if group == "frogs" and sleep.count():
                        sleep.first.click()
                    elif p.locator("[data-d2=attack]:enabled").count():
                        click(p, "attack")
                    else:
                        click(p, "guard")
                elif stage == "declare":
                    assert (
                        bt["pc"] == bt["enemy"] == 0
                        and other.locator("[data-d2=ready]").is_disabled()
                    )
                    acted = False
                    if (
                        group == "bandits"
                        and bt["round"] == 1
                        and not bt["ambush"]["max"]
                    ):
                        assert "prepares Hold Person" in p.inner_text("#d2 aside")
                    if group == "frogs" and p == f and a["slots"]["sleep"]["n"]:
                        for t in foes:
                            select(t)
                            button = p.locator(
                                "[data-d2=effect]:enabled", has_text="Sleep"
                            )
                            if button.count():
                                button.first.click()
                                acted = True
                                break
                    elif group == "frogs" and p == h:
                        spells = p.locator("[data-d2=effect]:enabled", has_text="Bless")
                        if spells.count():
                            spells.first.click()
                            acted = True
                        elif p.locator("[data-d2=heal]:enabled").count():
                            click(p, "heal")
                            acted = True
                    elif group == "bandits" and p == h and bt["round"] == 1:
                        ward = p.locator("[data-d2=effect]:enabled", has_text="Bryn")
                        if ward.count():
                            ward.last.click()
                            acted = True
                    elif group == "bandits" and p == h:
                        for t in foes:
                            select(t)
                            hold = p.locator(
                                "[data-d2=effect]:enabled", has_text="Hold Person"
                            )
                            if hold.count():
                                hold.last.click()
                                acted = True
                                break
                    if not acted and p == f and group == "bandits" and bt["round"] == 1:
                        shield = p.locator(
                            "[data-d2=effect]:enabled", has_text="Shield"
                        )
                        if shield.count():
                            shield.first.click()
                            acted = True
                    if (
                        not acted
                        and p == f
                        and a["slots"]["magic missile"]["n"]
                        > (1 if group == "frogs" else 0)
                    ):
                        for t in sorted(foes, key=lambda x: -x["hp"]):
                            select(t)
                            if p.locator("[data-d2=magic]:enabled").count():
                                click(p, "magic")
                                acted = True
                                break
                    if not acted:
                        click(p, "ready")
                else:
                    assert not p.locator("[data-d2=effect]:enabled").count()
                    t = foes[0]
                    select(t)
                    if p.locator("[data-d2=attack]:enabled").count():
                        click(p, "attack")
                    elif not bt["moved"] and dist(t) > 4.2:
                        for dx, dy in ((0, 1), (1, 0), (-1, 0), (0, -1), (1, 1)):
                            move(p, t["x"] + dx, t["y"] + dy)
                            fresh = state()
                            if next(x for x in fresh["heroes"] if x["id"] == uid) != a:
                                break
                        else:
                            click(p, "guard")
                    else:
                        click(p, "guard")
                settle(p)
            if company:
                end=state()
                print('final',[(m['name'],m['hp']) for m in end['monsters'] if m['group']=='frogs'],[(t['name'],t['hp'],t['xp'],t['defeats']) for t in end['heroes']])
                print('companions after battle',[(a['name'],a['hp'],a['order']) for x in end['heroes'] for a in x['company']])
                assert not end['battle']
                for page,hero in zip([f,h],end['heroes']):
                    assert page.evaluate("aHp(party().find(m=>m.id==='al'))")==hero['company'][0]['hp']
                    assert page.evaluate("lj(retKey(CUR)).members.find(m=>m.id==='al').hp")==hero['company'][0]['hp']
                print("PASS owner rosters")
                return
            assert not sighting, "No opening shot"
            print("end", state()["log"][-8:])
            if first:
                assert not state()["battle"]
                f.wait_for_timeout(850)
                received=f.evaluate('cues')
                expected=['MISS' if not v['n'] else 'HIT −'+str(v['n']) if v['n']>0 else '+'+str(-v['n'])+' HP' for v in state()['impacts']]
                print('leader feedback',received,f.evaluate('plays'))
                print('guest feedback',h.evaluate('[cues,plays]'))
                assert len(received)==state()['impactSeq']
                guest=h.evaluate('cues')
                assert len(guest)==len(received)-guest_baseline
                assert f.evaluate("plays.length") == len(received)
                assert h.evaluate("plays.length") == len(guest)
                if len(received)<=32:assert sorted(received)==sorted(expected)
                print("PASS first level",group,[(x["name"],x["hp"],x["xp"],x["defeats"]) for x in state()["heroes"]])
                return
            assert not state()["battle"] and all(
                m["hp"] == 0 for m in state()["monsters"] if m["group"] == group
            )
            assert (reloaded or martial) and view(h) == view(f)
            print(
                "PASS",
                group,
                [(x["name"], x["hp"], x["xp"], x["spent"]) for x in state()["heroes"]],
            )
            for page in (f, h):
                assert page.evaluate('CUR.xpTotal>0&&CUR.tally.kills["Giant frog"]===3')

        fight("frogs")
        if first:sys.exit(0)
        for y in (30.5, 28.5, 26.5, 24.5):
            move(h, 20.5, y)
            if state()["battle"]:
                break
        fight("bandits")
        if "--watch" in sys.argv:
            assert martial and state()["watch"]

            def travel(p, x, y, radius=0):
                for i in range(16):
                    s = state()
                    if s["battle"]:
                        fight(s["battle"]["group"])
                        continue
                    who = 0 if p == f else 1
                    a = s["heroes"][who]
                    if (
                        (a["x"] - x - 0.5) ** 2 + (a["y"] - y - 0.5) ** 2
                    ) ** 0.5 <= radius:
                        return
                    goal = p.evaluate(
                        """([s,i,x,y,r])=>{
                     const G=SharedDungeon.geometry,map={...RAW.moathouse,...s.edition};
                     const end=G.paths(map,s,s.heroes[i],100).find(z=>Math.hypot(z.x-x-.5,z.y-y-.5)<=r);
                     if(!end)return null;
                     let z=end;while(z.steps>12)z=z.prev;return [z.x,z.y]}""",
                        [s, who, x, y, radius],
                    )
                    print(
                        "travel",
                        a["name"],
                        s["floor"],
                        a["x"],
                        a["y"],
                        goal,
                        "toward",
                        x,
                        y,
                    )
                    assert goal, (x, y, status(p))
                    move(p, *goal)
                    assert state()["battle"] or state()["heroes"][who] != a, status(p)
                raise Exception("route failed")

            def interact(key, k="watch"):
                t = f.locator(
                    "#d2 aside " + '[data-d2="' + k + '"][data-id="' + key + '"]'
                ).first
                assert t.count(), (key, status(f))
                t.click(timeout=3000)
                settle(f)
                print("action", key, state()["log"][-2:])
                assert view(f) == view(h)

            def stairs11(x, y, floor):
                travel(f, x, y, 1)
                travel(h, x, y, 3)
                f.locator("#d2 aside [data-d2=stairs]").click(timeout=4000)
                settle(f)
                print("stairs", state()["floor"])
                assert state()["floor"] == floor
                assert view(f) == view(h)

            travel(f, 21, 26, 1)
            interact("satchel")
            stairs11(17, 30, "2nd-floor")
            travel(f, 15, 28)
            interact("1", "door")
            travel(f, 14, 8)
            interact("book")
            travel(f, 36, 4)
            interact("recall")
            assert state()["watch"]["signal"]
            travel(f, 41, 13)
            interact("ring")
            assert state()["watch"]["ring"]
            travel(h, 37, 16, 1)
            travel(f, 36, 30, 1)
            interact("purse")
            assert state()["watch"]["purse"]
            travel(f, 18, 28)
            interact("2", "door")
            stairs11(17, 30, "1st-floor")
            stairs11(24, 10, "dungeon")
            travel(f, 27, 21)
            interact("open8")
            travel(f, 26, 21)
            before = state()
            prior = [
                p.evaluate(
                    "()=>{const copy=structuredClone(CUR);awardXPTo(copy,50);return [+copy.xpTotal,+copy.wealthGP]}"
                )
                for p in (f, h)
            ]
            interact("rescue")
            after = state()
            assert after["watch"]["rescue"]
            for a, previous in zip(after["heroes"], before["heroes"]):
                assert (
                    a["xp"] == previous["xp"] + 50
                    and a["coins"]["gp"] == previous["coins"].get("gp", 0) + 20
                )
            assert not f.locator("#d2 aside [data-id=rescue]").count()
            for p, (xp, gp) in zip((f, h), prior):
                assert p.evaluate("[+CUR.xpTotal,+CUR.wealthGP]") == [xp, gp + 20]
            print("PASS upper watch, nest, keys, rescue, rewards", after["watch"])
        if editor:
            assert (
                state()["editionNumber"] == 1
                and "ripple" in state()["edition"]["groups"][0]["intro"]
            )
            print("PASS v1 retained after combat and reconnect")
        if martial:
            print("maneuvers", used)
            spent = state()["heroes"][1]["ammoSpent"].get("arrow", 0)
            print("arrows", spent, h.evaluate("ammoCount(curWeapon().ammo)"))
            assert spent and h.evaluate("ammoCount(curWeapon().ammo)") == 24 - spent
            print("PASS arrow receipts", spent)
            assert f.evaluate("CUR.items.find(i=>i._id==='bottle').thirdsLeft") == 2
            assert state()["heroes"][1]["hand"] == 1
            print("PASS one potion third and weapon swap")
        for page, actor in zip((f, h), state()["heroes"]):
            for k, n in actor["spent"].items():
                assert (
                    page.evaluate(
                        "k=>memList(CUR).find(e=>nkey(e.name)===k).cast",
                        k.split("/")[0],
                    )
                    == n
                )
        print("PASS all sheet charges")
    except Exception:
        for p in b.contexts:
            print(p.pages[0].url, p.pages[0].inner_text("body")[:480])
        raise
    finally:
        b.close()
