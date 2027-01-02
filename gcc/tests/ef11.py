"""EF11. Run with the D2 SDK fixtures and a clean demo-d2 Firestore emulator."""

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
 ADNDWhere.camp=()=>'demo';await GHEffectSync.open([CUR._id]);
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
            p.evaluate("""()=>{
              window.seat=db.doc('campaigns/demo/parties/'+pid+'/effects/Fenn');
              window.stopWatch=A.watch('demo',pid,s=>window.view=s);
            }""")
            p.wait_for_function("window.view?.cards.Bryn && view.cards.Fenn")
        f.evaluate("addFx(ME0,'bless',6,'private source')")
        f.wait_for_function("view.cards.Fenn.sharedEffects?.includes('Bless')")
        h.wait_for_function("view.cards.Fenn.sharedEffects?.includes('Bless')")
        print("visible", h.evaluate("view.cards.Fenn.sharedEffects"))
        data=h.evaluate("(async()=> (await seat.get()).data())()")
        assert 'private' not in data['payload']
        for p in (f,h):
            assert p.evaluate("""async d=>{
             try{await seat.set(d);return false}catch(e){return e.code==='permission-denied'}
            }""",data if p==f else dict(data,revision=data['revision']+1,uid='bob'))
        f.wait_for_function("view.cards.Fenn.sharedEffects?.includes('Bless')")
        f.evaluate("fxToggle(ME0,'bless')")
        h.wait_for_function("view.cards.Fenn.sharedEffects?.includes('suppressed')")
        h.evaluate("stopWatch();window.view=null")
        f.evaluate("fxToggle(ME0,'bless')")
        f.wait_for_function("view.cards.Fenn.sharedEffects?.includes('Bless')&&!view.cards.Fenn.sharedEffects.includes('suppressed')")
        h.evaluate("()=>{window.stopWatch=A.watch('demo',pid,s=>window.view=s)}")
        h.wait_for_function("window.view?.cards.Fenn?.sharedEffects?.includes('Bless')&&!view.cards.Fenn.sharedEffects.includes('suppressed')")
        h.evaluate("""()=>{PTY.camp='demo';PTY.party=view.party;PTY.cards=view.cards;PTY.pid=pid;ptyWin()}""")
        assert 'Bless' in h.inner_text('#win')
        h.evaluate('closeWin()')
        f.evaluate("fxDrop(ME0,'bless')")
        h.wait_for_function("!view.cards.Fenn.sharedEffects?.includes('Bless')")
        f.evaluate("addFx(ME0,'bless',6,'Test')")
        h.wait_for_function("view.cards.Fenn.sharedEffects?.includes('Bless')")
        f.evaluate("addMinutes(CUR,6)")
        h.wait_for_function("!view.cards.Fenn.sharedEffects?.includes('Bless')")
        h.evaluate("A.leave('demo',pid,'Bryn')")
        f.wait_for_function("view.party.roster.length===1")
        h.wait_for_function("view.party.roster.length===1 && !view.cards.Fenn.sharedEffects")
        print("left party")
        assert h.evaluate("""async()=>{try{await seat.get({source:'server'});return false}
          catch(e){return e.code==='permission-denied'}}""")
        print("PASS EF11 sync, permissions, suppression, reconnect, removal, expiry and leave")
    except Exception:
        for p in (f,h):
            print(p.evaluate("""async()=>[CUR?._id,window.view?.cards?.Fenn?.sharedEffects,
                window.seat&&await seat.get({source:'server'}).then(d=>d.data(),e=>e.code),
                GHEffects.list(CUR._id).map(e=>e.type).slice(-8)]"""))
        raise
    finally:
        b.close()
