"""D2.1 browser test. Same fresh demo-d2 emulator and SDK setup as shared_dungeon.py.
Run from gcc. Authentication is mocked and user-list cloud sync disabled. Uses live dice.
"""

from pathlib import Path
import os, sys, threading, json, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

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
    p.set_default_timeout(30000)
    p.on("pageerror", lambda e: print("PAGE ERR", e.stack[:270]))
    p.on("dialog", lambda d: d.accept())
    p.on("console", lambda m: print(m.text[:165]) if m.type == "warning" else None)
    return p


def create(p):
    p.goto(base + "campaign-detail.html?id=demo", wait_until="domcontentloaded")
    p.wait_for_selector('#play-card a[href*="create=1"]')
    assert not p.evaluate("localStorage.getItem('gcc-add1e-chars')")
    print("card", p.inner_text("#play-card"))
    p.click('#play-card a[href*="create=1"]')
    p.wait_for_selector("#cc-next:visible")
    print("creator", p.url)
    assert p.url.endswith("adnd-game.html?campaign=demo")
    for i in range(20):
        p.click("#cc-next")
        if p.locator("[data-cls=fighter]").count():
            break
        p.click("#cc-back")
        p.click("#cc-roll")
    p.click("[data-cls=fighter]")
    p.click("#cc-next")
    p.fill("#cc-name", "Dara")
    p.select_option("#cc-align", index=1)
    for name in ["Long Sword", "Dagger", "Spear", "Hand Axe"]:
        if p.locator('[data-prof="' + name + '"]').count():
            p.click('[data-prof="' + name + '"]')
    for i in range(4):
        if p.locator("#cc-next").is_enabled():
            break
        p.locator("[data-prof]:not(.on)").first.click()
    p.click("#cc-next")
    p.click("#cc-kit")
    p.click("#cc-next")
    print("finish", p.inner_text("#cc-next"))
    p.click("#cc-next")
    p.wait_for_selector("#lb-enter")
    cid = p.evaluate("joinedId()")
    print(
        "lobby",
        cid,
        p.evaluate(
            "allChars().map(c=>[c.ownerUid,c._born,c.characterName,c.hpCurrent])"
        ),
    )
    assert cid and p.evaluate(
        "async()=> (await ADNDParty.myPlayer('demo')).charId===joinedId() && allChars().length===1"
    )
    p.click("#lb-enter")
    p.wait_for_function("!!CUR&&SC==='hommlet'")
    print("PASS Hommlet", p.evaluate("[CUR._id,CUR.characterName,SC]"))
    return cid


server = ThreadingHTTPServer(("127.0.0.1", 8061), Serve)
threading.Thread(target=server.serve_forever, daemon=True).start()
seed("", {"ownerUid": "gm", "name": "Greyhawk", "system": "add1e"})
seed("/players/fresh", {"name": "Fresh"})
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
        cid = create(f)

        def click(p, k):
            p.locator("#d2 [data-d2=" + k + "]:enabled").first.click()

        def status(p):
            return (
                p.inner_text("#d2 aside")[:450]
                if p.locator("#d2 aside").count()
                else p.inner_text("body")[-290:]
            )

        h = profile("bob")
        h.goto(base + "adnd-game.html?campaign=demo", wait_until="domcontentloaded")
        h.wait_for_function('!!window.GraycloakOSRIC3&&!!SPB&&joinedId()==="Bryn"')
        h.evaluate(
            """async([id,cls,first])=>{
  const c={_id:id,_system:'add1e',characterName:id,race:'human',characterClass:cls,level:'5',alignment:'Neutral',moveBase:'12"',hpMax:28,hpCurrent:id==='Fenn'?18:28,str:17,int:16,wis:16,dex:15,con:14,cha:11,ac:4,acBase:4,acDexAdj:0,proficiencies:['Long Sword','Dagger','Mace'],items:[],weapons:[{name:cls==='Fighter'?'Long Sword':'Mace'}],wealthGP:30};
  if(first)saveChar(c);if(!CUR)await enterWorld(id);await loadScene('moathouse');
  if(first&&cls==='Cleric'){CUR.spells=[{name:'Cure Light Wounds',level:1,cls:'cleric',qty:2,cast:0,memorized:true}];saveChar(CUR)}
  }""",
            ["Bryn", "Cleric", True],
        )

        f.evaluate("loadScene('moathouse')")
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
            click(p, "join")
            p.wait_for_function(
                "document.querySelector('#d2 [data-d2=leave]')||document.querySelector('#d2 strong')?.innerText.includes('error')"
            )
            print("entered", status(p))

        def state():
            return f.evaluate(
                "async()=> JSON.parse((await db.doc('campaigns/demo/parties/'+pid+'/delves/moathouse').get({source:'server'})).data().payload)"
            )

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
        assert state()["battle"]

        def view(p):
            return p.evaluate(
                """()=>Array.from(document.querySelectorAll('#d2 .d2line,#d2 .d2token')).map(el=>[el.title,el.innerText,el.style.left,el.style.top])"""
            )

        assert view(f) == view(h)
        print("PASS both boards and logs match at combat start")
        healed = False
        for i in range(55):
            s = state()
            bt = s["battle"]
            if not bt:
                break
            uid = bt["queue"][0]
            p = f if uid == cid else h
            p.wait_for_selector("#d2 [data-d2=end]:enabled")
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
                if not state()["battle"]["moved"]:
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

        print("PASS fresh player Moathouse multiplayer")
        f.goto(base + "campaign-detail.html?id=demo", wait_until="domcontentloaded")
        f.wait_for_selector('#play-card a[href*="adnd-game"]')
        assert not f.locator('#play-card a[href*="create=1"]').count()
        print("PASS returning campaign card")

        seed("/players/imported", {"name": "Imported"})
        i = profile("imported")
        i.goto(base + "adnd-game.html?campaign=demo", wait_until="domcontentloaded")
        i.wait_for_function("CAMP_MEMBER===true")
        i.evaluate(
            """()=>{saveChar({_id:'old',characterName:'Mira',ownerUid:'imported',characterClass:'Fighter',level:'1',race:'human',hpCurrent:8,hpMax:8,items:[],weapons:[]});renderLobby()}"""
        )
        i.click("[data-joinas=old]")
        i.wait_for_selector("[data-check-approval]")
        assert not i.locator("#lb-enter").count()
        print("PASS imported character waiting")
        g = profile("gm")
        g.goto(base + "campaign-detail.html?id=demo", wait_until="domcontentloaded")
        g.wait_for_function("GCCAuth.getUser()?.uid==='gm'")
        result = g.evaluate("GCCInvite.approveCharacter('demo','imported','old')")
        assert result['ok'], result
        i.click("[data-check-approval]")
        i.wait_for_selector("#lb-enter")
        assert i.evaluate("joinedId()==='old'")
        print("PASS GM approval and lobby refresh")

    except Exception:
        for p in b.contexts:
            print(p.pages[0].url, p.pages[0].inner_text("body")[:480])
        raise
    finally:
        b.close()
