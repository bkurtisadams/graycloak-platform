"""D2 integration test. Use a clean local emulator as described in D2-SHARED-DUNGEON.md."""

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


def seed():
    url = "http://127.0.0.1:8242/v1/projects/demo-d2/databases/(default)/documents/campaigns/demo"
    for suffix, fields in [
        ("", {"ownerUid": "gm"}),
        ("/players/alice", {"charId": "Fenn"}),
        ("/players/bob", {"charId": "Bryn"}),
    ]:
        req = urllib.request.Request(
            url + suffix,
            method="PATCH",
            headers={
                "Authorization": "Bearer owner",
                "Content-Type": "application/json",
            },
            data=json.dumps(
                {"fields": {k: {"stringValue": v} for k, v in fields.items()}}
            ).encode(),
        )
        assert urllib.request.urlopen(req).status == 200


def load(p, user, pc, cls, first=True):
    p.goto("http://127.0.0.1:8070/adnd-game.html", wait_until="domcontentloaded")
    print("goto", user)
    p.wait_for_function("!!window.GraycloakOSRIC3&&!!SPB")
    p.evaluate(
        """async([id,cls,first])=>{
 const c={_id:id,_system:'add1e',characterName:id,race:'human',characterClass:cls,level:'5',alignment:'Neutral',moveBase:'12"',hpMax:28,hpCurrent:id==='Fenn'?18:28,str:17,int:16,wis:16,dex:15,con:14,cha:11,ac:4,acBase:4,acDexAdj:0,proficiencies:['Long Sword','Dagger','Mace'],items:[],weapons:[{name:cls==='Fighter'?'Long Sword':'Mace'}],wealthGP:30};
 if(first)saveChar(c);if(!CUR)await enterWorld(id);await loadScene('moathouse');
 if(first&&cls==='Cleric'){CUR.spells=[{name:'Cure Light Wounds',level:1,cls:'cleric',qty:2,cast:0,memorized:true}];saveChar(CUR)}
 }""",
        [pc, cls, first],
    )
    for js in ["app", "firestore"]:
        p.add_script_tag(path=str(sdk / (js + ".js")))
    p.evaluate(
        """async u=>{
 firebase.initializeApp({projectId:'demo-d2'});window.db=firebase.firestore();db.settings({experimentalForceLongPolling:true});db.useEmulator('127.0.0.1',8242,{mockUserToken:{sub:u}});
 ADNDParty.useDb(db,u);CUR._campaign='demo';window.A=ADNDParty;
 }""",
        user,
    )


def click(p, k):
    p.locator("#d2 [data-d2=" + k + "]:enabled").first.click()


def status(p):
    return (
        p.inner_text("#d2 aside")[:450]
        if p.locator("#d2 aside").count()
        else p.inner_text("body")[-290:]
    )


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.environ.get("D2_CHROMIUM"), args=["--no-proxy-server"]
    )
    seed()
    f, h = [
        b.new_context(viewport={"width": 1400, "height": 920}).new_page()
        for i in range(2)
    ]
    for p in [f, h]:
        p.set_default_timeout(30000)
        p.route("**/*", handler)
        p.on("pageerror", lambda e: print("PAGE ERR", e.stack[:340]))
        p.on(
            "console",
            lambda m: (
                print(m.text[:230])
                if m.type in ["warning", "error"]
                and "Failed to load resource" not in m.text
                else None
            ),
        )
        p.on("dialog", lambda d: d.accept())
    try:
        load(f, "alice", "Fenn", "Fighter")
        load(h, "bob", "Bryn", "Cleric")
        print("loaded")
        # Capture the ordinary attack before adding private effects. The shared
        # weapon must stay neutral even when the owner joins already blessed.
        base=f.evaluate("""()=>{
          const p=attackProfile(ME0,curWeapon(),null,null);
          addFx(ME0,'bless',1,'private source');
          addFx(ME0,'str',2,'private source',{n:3});
          addFx(ME0,'pfe',3,'private source');
          fxToggle(ME0,'pfe');
          return [p.hit,p.damage,nowAbs()];
        }""")
        f.evaluate("""()=>{CUR.items.push({_id:'torches',name:'Torch',qty:2,weight:25});saveChar(CUR)}""")
        h.evaluate("""()=>{CUR.items.push({_id:'lamp',name:'Lantern',qty:1,st:{fuel:1}},
          {_id:'pint',name:'Oil (lamp)',qty:1});saveChar(CUR)}""")
        pid = f.evaluate("A.form('demo','Fenn',{card:ptyCard()})")
        print("formed", pid)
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
            click(p, "join")
            p.wait_for_function(
                "document.querySelector('#d2 [data-d2=leave]')||document.querySelector('#d2 strong')?.innerText.includes('error')"
            )
            print("entered", status(p))

        def state():
            return f.evaluate(
                "async()=> JSON.parse((await db.doc('campaigns/demo/parties/'+pid+'/delves/moathouse').get({source:'server'})).data().payload)"
            )

        hero=next(x for x in state()["heroes"] if x["id"]=="Fenn")
        assert [hero["hit"],hero["bonus"]]==base[:2]
        assert hero["timed"]["bless"]==(base[2]+1)*10
        assert hero["timed"]["str"][0][0]==(base[2]+2)*10
        assert "pfe" not in hero["timed"] and "private source" not in json.dumps(hero)
        print("PASS EF13 neutral weapon, timed Strength and Bless, suppressed ward and private source")

        def settle(p):
            p.wait_for_function(
                "!document.querySelector('#d2 strong')?.innerText.includes('Waiting for the leader')"
            )
            p.wait_for_timeout(180)

        def move(p, x, y):
            p.evaluate(
                """([x,y])=>{const t=document.querySelector('.d2grid'),r=t.getBoundingClientRect();t.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+x*r.width/52,clientY:r.top+y*r.height/42}))}""",
                [x, y],
            )
            settle(p)

        def toggle(p):
            panel=p.locator('#d2 details').filter(has_text="Equipment and aid")
            panel.locator('summary').click()
            panel.locator('[data-d2=utility]').filter(has_text="Light ").first.click()
            settle(p)
            p.wait_for_function("!!litRow(CUR)")
        toggle(f)
        toggle(h)
        assert f.evaluate("litRow(CUR).st.burn===60&&CUR.items.find(r=>r._id==='torches').qty===1")
        assert h.evaluate("litRow(CUR).st.fuel===1")
        print('PASS EF14 shared torch stack and lantern ignition')

        checks = h.evaluate("""async()=>{
   const ref=db.doc('campaigns/demo/parties/'+pid+'/delves/moathouse'),data=(await ref.get()).data(),r=[];
   for(const go of [()=>ref.set({...data,revision:data.revision+1,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}),()=>ref.collection('orders').doc('Fenn').set({revision:data.revision,uid:'bob',payload:'{}',token:'test'}),()=>ref.collection('orders').doc('Bryn').set({revision:data.revision-1,uid:'bob',payload:'{}',token:'test'})]){
    try{await go();r.push('BAD')}catch(e){r.push(e.code)}
   }
   return r
  }""")
        print("permissions", checks)
        assert checks == ["permission-denied"] * 3
        click(h, "heal")
        settle(h)
        print("heal", f.evaluate("CUR.hpCurrent"), h.evaluate("CUR.spells[0].cast"))
        assert f.evaluate("curHp()>18") and h.evaluate("CUR.spells[0].cast") == 1
        move(f, 20.5, 33.5)
        print("move", state()["heroes"][0])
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
        snapshot=state()
        minute=snapshot['modifierBase']+snapshot['rounds']
        elapsed=minute-base[2]
        assert 0<elapsed<60
        assert f.evaluate("litRow(CUR).st.burn")==60-elapsed
        assert h.evaluate("litRow(CUR).st.fuel")==241-elapsed
        assert not h.evaluate("CUR.items.some(r=>r._id==='pint')")
        assert f.evaluate("nowAbs()")==minute==h.evaluate("nowAbs()")
        lamp=h.evaluate('litRow(CUR).st.lightFx.id')
        print('PASS EF14 same clock, torch consumption and automatic refill',elapsed)
        assert state()["battle"]
        load(h, "bob", "Bryn", "Cleric", False)
        h.evaluate("ptyCheck()")
        h.wait_for_selector("#d2 .d2view")
        print("restored", status(h))
        assert h.evaluate('litRow(CUR).st.lightFx.id')==lamp
        assert h.evaluate('litRow(CUR).st.fuel')==241-elapsed
        print('PASS EF14 same ignition and fuel on reconnect')

        def view(p):
            return p.evaluate(
                """()=>Array.from(document.querySelectorAll('#d2 .d2line,#d2 .d2token')).map(el=>[el.title,el.innerText,el.style.left,el.style.top])"""
            )

        assert view(f) == view(h)
        print("PASS both boards and logs match after reconnect")
        healed = False
        for i in range(140):
            s = state()
            bt = s["battle"]
            if not bt:
                break
            uid = bt["queue"][0]
            p = f if uid == "Fenn" else h
            if bt["phase"] == "step":
                click(p, "step")
                settle(p)
                continue
            if bt["round"] == 0:
                assert bt["ambush"]["delays"][uid] < bt["seg"]
                click(p, "guard")
                settle(p)
                continue
            key = "ready" if bt["phase"] == "declare" else "end"
            p.wait_for_selector(f"#d2 [data-d2={key}]:enabled")
            if (
                p == h
                and not healed
                and p.locator("#d2 [data-d2=heal]:enabled").count()
            ):
                click(h, "heal")
                settle(h)
                print("combat cure", state()["log"][-5:])
                healed = True
                continue
            if bt["phase"] == "declare":
                click(p, "ready")
                settle(p)
                continue
            a = next(x for x in s["heroes"] if x["id"] == uid)
            foes = [
                x for x in s["monsters"] if x["group"] == bt["group"] and x["hp"] > 0
            ]
            dist = lambda x: (a["x"] - x["x"]) ** 2 + (a["y"] - x["y"]) ** 2
            t = min(foes, key=dist)
            if dist(t) > 4.1 and not bt["moved"]:
                cells = [
                    dict(x=t["x"] + x, y=t["y"] + y)
                    for x, y in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1)]
                ]
                dest = min(
                    (
                        z
                        for z in cells
                        if not any(
                            x["x"] == z["x"] and x["y"] == z["y"]
                            for x in s["heroes"] + foes
                        )
                    ),
                    key=dist,
                )
                move(p, dest["x"], dest["y"])
                if next(x for x in state()["heroes"] if x["id"] == uid) == a:
                    click(p, "end")
                    settle(p)
            elif dist(t) <= 4.1:
                p.locator('#d2 aside [data-id="' + t["id"] + '"]').first.click()
                click(
                    p,
                    (
                        "attack"
                        if p.locator("#d2 [data-d2=attack]:enabled").count()
                        else "end"
                    ),
                )
                settle(p)
            else:
                click(p, "end")
                settle(p)
            print(i, uid, state()["log"][-2:])
        s = state()
        assert not s["battle"] and all(
            x["hp"] == 0 for x in s["monsters"] if x["group"] == "frogs"
        )
        assert view(f) == view(h)
        print(
            "reward",
            [(p.evaluate("[CUR.xpTotal,CUR.tally,CUR.hpCurrent]")) for p in [f, h]],
        )
        for p in [f, h]:
            assert p.evaluate('CUR.xpTotal>0&&CUR.tally.kills["Giant frog"]===3')
        opener=f if next(pc for pc in s["heroes"] if pc["id"]=="Fenn")["hp"] else h
        # Approach beside the wall so the open door does not expose us to bandits.
        move(opener, 18.5, 31.5)
        move(opener, 18.5, 29.5)
        opener.locator('#d2 .d2token[data-d2=door][data-id="2"]').click()
        settle(opener)
        print("door", state()["doors"])
        assert h.locator('#d2 .d2token[data-d2=door][data-id="2"]').inner_text() == "▣"
        before = h.evaluate("[CUR.xpTotal,CUR.tally,CUR.spells[0].cast]")
        load(h, "bob", "Bryn", "Cleric", False)
        h.evaluate("ptyCheck()")
        h.wait_for_selector("#d2 .d2view")
        assert before == h.evaluate("[CUR.xpTotal,CUR.tally,CUR.spells[0].cast]")
        print("PASS reconnect reward")
        if state()["battle"]:
            print("Withdrawing from", state()["battle"]["group"])
            click(f, "retreat")
            settle(f)
        else:
            click(h, "leave")
            settle(h)
            click(f, "leave")
            settle(f)
        assert not state()["battle"] and not any(x["active"] for x in state()["heroes"])
        click(h, "close")
        click(f, "close")
        assert f.evaluate("litRow(CUR).st.burn===60-(nowAbs()-"+str(base[2])+")")
        assert h.evaluate("litRow(CUR).st.fuel===241-(nowAbs()-"+str(base[2])+")")
        print("PASS returned to solo with remaining fuel")
    except Exception:
        for p in [f, h]:
            try:
                print(status(p))
            except Exception:
                pass
        raise
    finally:
        b.close()
