"""D4 spell preparation and shared combat test. Same fresh demo-d2 emulator and SDK setup as shared_dungeon.py.
Run from gcc. Authentication is mocked and user-list cloud sync disabled. Uses live dice.
"""

from pathlib import Path
import os, sys, threading, json, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

d5 = "--enemy" in sys.argv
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


server = ThreadingHTTPServer(("127.0.0.1", 8061), Serve)
threading.Thread(target=server.serve_forever, daemon=True).start()
seed("", {"ownerUid": "gm", "name": "Greyhawk", "system": "add1e"})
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
                base + "adnd-game.html?campaign=demo" + ("&enemy=1" if d5 else ""),
                wait_until="domcontentloaded",
            )
            p.wait_for_function(
                "id=>!!window.GraycloakOSRIC3&&!!SPB&&joinedId()===id", arg=pc
            )
            p.evaluate(
                """async([id,cls])=>{
              const mu=id==='Nera',book=["Tenser's Floating Disc","Magic Missile","Read Magic","Shield","Sleep"];
              const c={_id:id,_system:'add1e',characterName:id,race:'human',characterClass:cls,level:id==='Nera'&&location.search.includes('enemy=1')?'12':'8',alignment:'Neutral',moveBase:'12"',hpMax:24,hpCurrent:mu?14:24,str:15,int:17,wis:16,dex:15,con:14,cha:11,ac:8,acBase:8,acDexAdj:0,proficiencies:['Dagger','Mace'],items:[],weapons:[{name:mu?'Dagger':'Mace'}],wealthGP:30,_bookInit:true,canPrepare:true,spells:mu?book.map(name=>({name,cls:'magic-user',level:1,qty:0,cast:0,memorized:false})):[]};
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
            if d5 and p == f:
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
            p.wait_for_selector("#d2 [data-d2=prepare]")
            print("before join", status(p)[:215])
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
        print("PASS both boards and logs match at combat start")
        used = set()
        healed = False
        missiles = 0
        for i in range(55):
            s = state()
            bt = s["battle"]
            if not bt:
                break
            uid = bt["queue"][0]
            p = f if uid == cid else h
            p.wait_for_selector("#d2 [data-d2=end]:enabled")
            other = h if p == f else f
            assert (
                "Your turn" in p.inner_text("#d2 .d3turn")
                and other.locator("#d2 [data-d2=end]").is_disabled()
            )
            actions = (
                ["Sleep", "Shield"] if p == f else ["Bless", "Protection From Evil"]
            )
            if p == h and "checked" not in used:
                p.locator("#d2 aside [data-d2=foe]").first.click()
                assert p.locator(
                    "[data-d2=effect]", has_text="Hold Person"
                ).first.is_disabled()
                used.add("checked")
                print("PASS frogs cannot be held")
            for spell in actions:
                if spell in used:
                    continue
                if spell == "Sleep":
                    p.locator("#d2 aside [data-d2=foe]").first.click()
                button = p.locator("#d2 [data-d2=effect]:enabled", has_text=spell)
                if button.count():
                    button.first.click()
                    settle(p)
                    print(spell, state()["log"][-6:])
                    assert any(
                        e["key"] == spell.lower() for e in state()["battle"]["effects"]
                    )
                    used.add(spell)
                    if spell == "Shield":
                        h.reload(wait_until="domcontentloaded")
                        h.wait_for_function(
                            '!!window.GraycloakOSRIC3&&!!SPB&&joinedId()==="Bryn"'
                        )
                        h.evaluate(
                            """async()=>{if(!CUR)await enterWorld('Bryn');if(SC!=='moathouse')await loadScene('moathouse');await ptyCheck();SharedDungeon.resume()}"""
                        )
                        h.wait_for_selector("#d2 .d2view")
                        assert "Shield (" in h.inner_text("#d2 aside")
                        assert view(h) == view(f)
                        print("PASS reconnect during combat")
                    break
            else:
                if not all(a in used for a in actions):
                    click(p, "end")
                    settle(p)
                    continue
                spell = None
            if spell:
                continue
            if p == f and missiles < 2:
                foe = max(
                    [
                        x
                        for x in s["monsters"]
                        if x["group"] == bt["group"] and x["hp"] > 0
                    ],
                    key=lambda t: t["hp"],
                )
                p.locator('#d2 aside [data-id="' + foe["id"] + '"]').first.click()
                if p.locator("#d2 [data-d2=magic]:enabled").count():
                    click(f, "magic")
                    settle(f)
                    missiles += 1
                    print("PASS missile", missiles, state()["log"][-4:])
                    continue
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

        assert (
            missiles
            and f.evaluate("memList(CUR).find(e=>nkey(e.name)==='magic missile').cast")
            == missiles
        )
        for page, keys in [
            (f, ["shield", "sleep"]),
            (h, ["bless", "protection from evil"]),
        ]:
            for key in keys:
                assert (
                    page.evaluate("k=>memList(CUR).find(e=>nkey(e.name)===k).cast", key)
                    == 1
                )
        print("PASS D4 uses", used)
        assert (
            healed
            and h.evaluate(
                'memList(CUR).find(e=>nkey(e.name)==="cure light wounds").cast'
            )
            == 1
        )
        print("PASS shared combat and spell charges")
        h.reload(wait_until="domcontentloaded")
        h.wait_for_function('!!window.GraycloakOSRIC3&&!!SPB&&joinedId()==="Bryn"')
        h.evaluate(
            """async()=>{if(!CUR)await enterWorld('Bryn');if(SC!=='moathouse')await loadScene('moathouse');await ptyCheck();SharedDungeon.resume()}"""
        )
        h.wait_for_selector("#d2 .d2view")
        assert h.evaluate(
            'memList(CUR).find(e=>nkey(e.name)==="cure light wounds").cast===1 && CUR.tally.kills["Giant frog"]===3'
        )
        print("PASS reconnect preserved remaining cure and kill tally")
        for y in (30.5, 28.5, 26.5, 24.5):
            move(h, 20.5, y)
            print("courtyard", state()["heroes"][1]["y"], state()["log"][-2:])
            if state()["battle"]:
                break
        assert state()["battle"]["group"] == "bandits"
        assert not state()["battle"].get("effects")
        if d5:
            for p in (f, h):
                assert "prepares Hold Person" in p.inner_text("#d2 aside")
                p.get_by_role("button", name="Select caster").first.click()
                assert "spells remaining" in p.inner_text("#d2 aside")
            print("PASS both players see cast", state()["battle"]["casts"])
            click(f, "guard")
            settle(f)
            click(h, "guard")
            settle(h)
            after = state()
            print("save", after["log"][-10:])
            assert any(
                "casts Hold Person" in line and "save d20" in line
                for line in after["log"]
            )
            assert view(f) == view(h)
            h.reload(wait_until="domcontentloaded")
            h.wait_for_function('!!window.GraycloakOSRIC3&&!!SPB&&joinedId()==="Bryn"')
            h.evaluate(
                """async()=>{if(!CUR)await enterWorld('Bryn');if(SC!=='moathouse')await loadScene('moathouse');await ptyCheck();SharedDungeon.resume()}"""
            )
            h.wait_for_selector("#d2 .d2view")
            assert view(h) == view(f) and after["battle"] == state()["battle"]
            print("PASS enemy spell reconnect", after["battle"])
            for i in range(45):
                s = state()
                bt = s["battle"]
                if not bt:
                    break
                uid = bt["queue"][0]
                p = f if uid == cid else h
                foes = [m for m in s["monsters"] if m["group"] == "bandits" and m["hp"]]
                a = next(x for x in s["heroes"] if x["id"] == uid)
                dist = lambda t: (a["x"] - t["x"]) ** 2 + (a["y"] - t["y"]) ** 2
                done = False
                for t in sorted(foes, key=lambda x: ("casting" not in x, dist(x))):
                    p.locator('#d2 aside [data-id="' + t["id"] + '"]').first.click()
                    for k in ("magic", "attack"):
                        if p.locator("#d2 [data-d2=" + k + "]:enabled").count():
                            click(p, k)
                            settle(p)
                            done = True
                            break
                    if done:
                        break
                if not done:
                    t = min(foes, key=dist)
                    if not bt["moved"] and dist(t) > 4.2:
                        for dx, dy in ((0, 1), (1, 0), (-1, 0), (0, -1)):
                            move(p, t["x"] + dx, t["y"] + dy)
                            if state()["battle"]["moved"]:
                                break
                    if bt["moved"] or not state()["battle"]["moved"]:
                        click(p, "guard")
                        settle(p)
                print(i, uid, state()["log"][-4:])
            assert not state()["battle"] and all(
                m["hp"] == 0 for m in state()["monsters"] if m["group"] == "bandits"
            )
            assert view(f) == view(h)
            print(
                "PASS courtyard victory",
                [(x["name"], x["hp"], x["xp"]) for x in state()["heroes"]],
            )
        else:
            if state()["battle"]["queue"][0] == cid:
                click(f, "guard")
                settle(f)
            h.wait_for_selector("#d2 [data-d2=end]:enabled")
            for foe in h.locator("#d2 aside [data-d2=foe]").all():
                foe.click()
                holds = h.locator(
                    "#d2 [data-d2=effect]:enabled", has_text="Hold Person"
                )
                if holds.count():
                    break
            print("hold choices", holds.all_inner_texts())
            holds.last.click(timeout=3000)
            settle(h)
            print("bandits", state()["log"][-12:])
            assert any("save d20" in line for line in state()["log"])
            assert h.evaluate(
                """memList(CUR).find(e=>nkey(e.name)==="hold person").cast===1"""
            )
            assert view(f) == view(h)
            print("PASS shared Hold Person against bandits")
    except Exception:
        for p in b.contexts:
            print(p.pages[0].url, p.pages[0].inner_text("body")[:480])
        raise
    finally:
        b.close()
