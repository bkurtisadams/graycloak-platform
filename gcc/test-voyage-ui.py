"""V19 isolated Chromium playthrough. Run from gcc with Python Playwright and Chromium installed.
The fleet persistence boundary is in memory. Map routing, calendar, weather, economy
and all dialog interactions use the shipped modules. Fix rolls to avoid encounters.
"""
import os
from playwright.sync_api import sync_playwright
from pathlib import Path
import re
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p = b.new_page(viewport={'width': 1366, 'height': 768})
    p.set_default_timeout(3000)
    errors = []
    p.on('pageerror', lambda e: errors.append(e.stack))
    html = Path('greyhawk-map.html').read_text()
    css = '\n'.join(re.findall('<style[^>]*>(.*?)</style>', html, re.S))
    p.route('http://localhost/ui', lambda r: r.fulfill(content_type='text/html', body='<style>' + css + '</style><svg id="hex-svg" width="5000" height="4000"></svg><button id="btn-voyage">Voyage</button><div id="toast"></div>'))
    p.goto('http://localhost/ui')
    p.add_script_tag(content='let _tt;' + html[html.index('function showToast(msg)'):].split('\n}')[0] + '\n}')
    ev = p.evaluate
    read = p.inner_text
    p.on('dialog', lambda d: d.accept())
    p.add_script_tag(content="window.state={hexData:{}};window.GCCSession={campaign:()=> 'demo',minute:()=> (569*364+6)*1440+480};window.GRID_COLS=146;window.GRID_ROWS=97;window.hexCenterDisplay=(c,r)=>({x:c*10,y:r*10});window.mapToStage=(x,y)=>({x,y});")
    for fn in ['darleneToInternal', 'hexIdStr', 'darleneColLabel', 'darleneDiagonal', 'waterTypeAtHex', 'shipStepAt', 'findShipPath', 'getHexTerrain', 'ghDateAdd', 'ghDateFromAbs']:
        src = html[html.index('function ' + fn + '('):]
        end = '}\n' if fn == 'hexIdStr' else '\n}'
        p.add_script_tag(content=src[:src.index(end) + len(end)])
    for module in ['gcc-encounter-data','adnd-bestiary','osric-wilderness','gcc-encounters','gcc-voyage-encounters']:
        p.add_script_tag(path=module+'.js')
    for n in ['landmarks', 'regions', 'terrain', 'world-rivers', 'world-roads', 'paths', 'seafaring', 'time', 'weather', 'weather-tables', 'land-weather', 'climate', 'voyage-mmo', 'ship-stores', 'ports', 'ship-economy', 'rng','subhex-data', 'voyage-map', 'voyage', 'finance', 'voyage-finance', 'voyage-cargo']:
        p.add_script_tag(path='gcc-' + n + '.js')
    p.add_script_tag(content="""
        window.hexCenterDisplay=window.hexCenter=GCCSubhexData.parentSvgCenter;
        window.stageToMap=window.mapToStage=(x,y)=>({x,y});
        window.GCCGeography={active:false};
        window.subhexShown=false;
        window.nativeSite=()=>null;
        window.worldRiverAt=new Map();
        window.worldRoadAt=new Map();
        window.GCCPaths.allRoadNames=()=>[];
        window.GCCPaths.allCrossings=()=>[];
    """)
    for fn in ['walkMapPath','chaikin','smoothPathD','meander','subhexDrawing','buildPathOverlay']:
        src=html[html.index('function '+fn+'('):]
        p.add_script_tag(content=src[:src.index('\n}')+2])
    ev("()=>{document.getElementById('hex-svg').appendChild(buildPathOverlay())}")
    ev('()=>{window.GH_CALENDAR=GHWeatherTables;Math.random=()=>0.69}')
    ev("()=>{const asset={name:'Surprise',type:'ship',id:'s',linkedVentureId:'v',location:'Verbobonc',conditionPct:100};window.GCCFleet={active:{asset,setup:{ship:'merchantman',complement:20,capt:'Hale',sday:1,smonth:0,syear:576}},blocked:()=>false,mount:()=>{},html:()=>'',scope:()=>':test',captureSetup:()=>{},flush:async()=>true,save(){\n   const ship=this.active;\n   ship.asset=GCCFinance.findAsset('s');\n   ship.voyage=GCCVoyage.state.voyage;\n   ship.routeLegs=GCCVoyage.state.routeLegs;\n },economyChanged(){\n   this.active.economy=GCCShipEconomy.snapshot(this.active.asset,GCCFinance.getState(),GCCVoyageCargo.getStore());\n   this.save();\n },otherPurchases:()=>0};GCCFinance.shipScope(':test',asset);GCCVoyageFinance.shipScope(':test',asset);GCCVoyageCargo.shipScope(':test');GCCVoyage.enter();GCCVoyage.restoreShip(GCCFleet.active)}")

    def click(s):
        if s in ['[data-tab=setup]','[data-tab=treasury]','[data-tab=log]'] and not p.is_visible(s):
            p.click('.ve-nav-more summary')
        p.locator(s).first.click()
        p.wait_for_timeout(240)

    def check_layout(name):
        assert not errors, errors
        assert ev("()=>[...document.querySelectorAll('#voyage-panel, #voyage-panel .ve-pane.active, #ve-helm-footer')].every(el=>el.scrollWidth<=el.clientWidth+1)"), name
        print(name, read('#ve-position-dock').replace('\n', ' '))

    # Isolate three local-map cases, then restore the stock world for the voyage.
    assert ev("""()=>{
        const sd=GCCSubhexData, api=GCCVoyageMap;
        const path=[40,41,42].map(row=>({col:50,row}));
        const home=sd.parentCenterAxial(50,40);
        const old=sd.getSubhex, pins=sd.findCellPinnedToLandmark;
        const original=document.querySelector('#path-overlay');
        const layer=original.cloneNode(false);
        original.replaceWith(layer);
        try{
            sd.getSubhex=(q,r)=>({terrain:'plains'});
            sd.findCellPinnedToLandmark=()=>null;
            const river=document.createElementNS('http://www.w3.org/2000/svg','path');
            const xy=(q,r)=>sd.subhexSvgCenter(q+home.Q,r+home.R);
            river.setAttribute('class','path-river');
            river.setAttribute('d',smoothPathD([xy(0,0),xy(2,4),xy(-2,10),xy(0,20)]));
            layer.appendChild(river);
            const bend=api.trace(path);
            if(!bend || !bend.pts.every(p=>river.isPointInStroke(Object.assign(river.ownerSVGElement.createSVGPoint(),{x:p.x,y:p.y}))))return false;
            river.remove();api.reset();
            // A completely dry band must block the connection.
            sd.getSubhex=(q,r)=>({terrain:r===home.R+10?'plains':'water_fresh'});
            if(api.trace(path))return false;
            // A one-cell island must be routed around, never through.
            api.reset();
            sd.getSubhex=(q,r)=>({terrain:r===home.R+10&&q===home.Q?'plains':'water_fresh'});
            const lake=api.trace(path);
            return lake && lake.pts.every(p=>{
                const c=sd.svgToAxial(p.x,p.y);
                return c.Q!==home.Q || c.R!==home.R+10;
            });
        }finally{
            sd.getSubhex=old;sd.findCellPinnedToLandmark=pins;
            layer.replaceWith(original);api.reset();
        }
    }""")
    def balance():
        return ev('GCCFinance.getState().ventures[0].treasuryGp')
    ev("()=>{window.GHWild={currentClock:()=>GCCVoyageMMO.stamp({year:570,month:2,day:2},1130)}}")
    click('[data-tab=setup]')
    def departure():
        return [p.input_value('#ve-s'+k) for k in ['year','month','day','time']]
    assert departure()==['570','2','2','18:50'], departure()
    p.check('#ve-schedule')
    p.fill('#ve-syear','571')
    click('[data-tab=route]')
    click('[data-tab=setup]')
    assert departure()[0]=='571'
    ev("()=>{delete window.GHWild}")
    click('#ve-clock')
    assert ev("GCCShipEconomy.date(GCCFleet.active)==='7 Needfest 569 CY'")
    assert departure()==['569','0','7','08:00'] and p.is_disabled('#ve-syear'), departure()
    p.select_option('#ve-ship', 'merchantman')
    p.fill('#ve-complement', '20')
    p.fill('#ve-capt', 'Hale')

    click('[data-tab=voyage]')
    check_layout('overview')
    click('[data-go=market]:visible')
    assert p.is_disabled('[data-vc-buy=consumer]')
    click('[data-tab=voyage]')
    click('[data-go=treasury]')
    p.fill('[name=amountGp]', '2000')
    p.fill('[name=memo]', 'Val and Kris')
    p.select_option('[name=category]', 'distribution')
    assert p.is_disabled('[data-vf-post]')
    p.select_option('[name=category]', 'capital')
    assert p.input_value('[name=memo]') == 'Val and Kris' and '2,000' in read('[data-vf-post]')
    click('[data-tab=market]')
    click('[data-tab=treasury]')
    assert p.input_value('[name=amountGp]') == '2000'
    check_layout('fund')
    click('[data-vf-post]')
    assert balance() == 2000 and '2,000' in read('#ve-feedback')
    click('[data-vf-books]')
    assert p.is_visible('[data-finance-tab=ledger].active')
    click('[data-finance-close]')
    click('[data-go=market]:visible')
    check_layout('market')
    p.fill('[data-vc-buy-qty=consumer]', '0')
    assert p.is_disabled('[data-vc-buy=consumer]')
    p.fill('[data-vc-buy-qty=consumer]', '1')
    click('[data-vc-buy=consumer]')
    assert balance() == 1850 and '150 gp' in read('#ve-feedback')
    click('[data-tab=route]')
    p.select_option('#ve-to', 'Dyvers')
    check_layout('route')
    click('#ve-addleg')
    click('#ve-legs details summary')
    print(read('#ve-legs'))
    assert '51 mi/day' in read('#ve-legs')
    assert 'lake · 60 mi · 30 base' in read('#ve-legs') and '11 crossings × 30 mi' in read('#ve-legs')
    check_layout('rates')
    # Same stage as the world map, including a high-zoom local view.
    def switch_scale(scale):
        return ev("""z=>{
            const svg=document.querySelector('#hex-svg');
            svg.style.transformOrigin='0 0';
            svg.style.transform='scale('+z+')';
            window.subhexShown=z>3;
            document.querySelector('#path-overlay').replaceWith(buildPathOverlay());
            GCCVoyage.mapChanged();
            GCCVoyage.mapZoom(z);
            const route=svg.querySelector('.voyage-route');
            const pin=svg.querySelector('.voyage-port');
            const ship=svg.querySelector('.voyage-ship');
            return {width:parseFloat(getComputedStyle(route).strokeWidth)*z,
              pin:pin.getBoundingClientRect().width,points:route.points.length,
              ship:ship?.dataset.symbol,course:route.getAttribute('points')};
        }""",scale)
    world=switch_scale(1)
    local=switch_scale(9.43)
    assert world['course']==local['course'] and local['points']>100
    for result in [world,local]:
        assert abs(result['width']-3)<0.05 and abs(result['pin']-12)<0.1,result
    assert ev("""()=>{
        const route=document.querySelector('.voyage-route');
        const river=document.querySelector('path.path-river[data-name="Velverdyva"]');
        return Array.from(route.points).slice(0,100).every(p=>river.isPointInStroke(p));
    }""")
    # Simulate a published river ending at the last riverside cell.
    # The next cell is open lake, and Dyvers is on the far shore.
    def shorten_mouth(gap):
        return ev("""gap=>{
          const river=document.querySelector('path.path-river[data-name="Velverdyva"]');
          const samples=[];
          walkMapPath(river,(x,y)=>samples.push({x,y}));
          const limit=samples.length-1;
          let tip=limit;
          for(;tip>0;tip--){
            const a=samples[tip],b=samples[limit];
            if(Math.hypot(a.x-b.x,a.y-b.y)>=gap)break;
          }
          river.setAttribute('d',samples.slice(0,tip+1).map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' '));
          GCCVoyage.mapChanged();
          return document.querySelector('#ve-chart-warning').textContent;
        }""",gap)
    assert not shorten_mouth(1.3), 'Adjacent lake should connect at river mouth'
    before=switch_scale(1)['course']
    assert 'Detailed map line unavailable' in shorten_mouth(12)
    assert not p.locator('.voyage-route').count()
    # Removing the actual MMO route must still prevent departure.
    ev("()=>{window.savedRoute=GCCVoyageMMO.route;GCCVoyageMMO.route=()=>null}")
    click('#ve-start')
    click('#ve-depart')
    assert not ev('!!GCCVoyage.state.voyage') and 'No connected water route' in read('#ve-feedback')
    ev("()=>{GCCVoyageMMO.route=window.savedRoute}")
    click('#ve-depart')
    check_layout('sail')
    assert ev("GCCVoyage.state.voyage.startDate==='7 Needfest 569 CY'")
    assert ev('!!GCCVoyage.state.voyage')
    assert ev('GCCVoyage.state.voyage.legs[0].path.some(h=>getHexTerrain(h.col,h.row).startsWith("water"))')
    assert p.locator('.voyage-ship').count()==1
    assert switch_scale(1)['course']==before
    before=switch_scale(1)['ship']
    shorten_mouth(12)
    if os.getenv('GM_EVENTS'):
        click('#vh-staff')
        p.fill('#vh-stores [name=load]', '600')
        click('#vh-stores button.primary')
    click('#vh-advance')
    assert ev('GCCVoyage.state.voyage.dayNumber===1')
    assert not errors,errors
    after=switch_scale(9.43)['ship']
    assert after!=before and after==switch_scale(1)['ship']
    assert ev('document.querySelectorAll(".voyage-trail").length===1')
    click('[data-tab=market]')
    assert p.is_disabled('[data-vc-sell]')
    click('[data-tab=voyage]')
    assert not p.is_visible('#vh-end')
    click('[data-tab=route]')
    assert not p.is_visible('#ve-addleg') and not p.is_visible('#ve-start')
    click('[data-tab=voyage]')
    assert 'Velverdyva' in read('#ve-strip')
    assert '3/3 watches' in read('#ve-strip') and '14 / 14 / 14' in read('#ve-strip')
    assert not p.locator('#vh-gm').count()
    if os.getenv('GM_EVENTS'):
        ev("()=>{GCCFleet.canTestEncounters=true}")
        click('[data-tab=route]')
        click('[data-tab=voyage]')
        original=ev('JSON.stringify(GCCVoyage.state.voyage)')
        click('#vh-gm')
        p.select_option('#vt-water','lake')
        assert p.is_disabled('#vt-live')
        assert 'Nyr Dyv' in read('#vt-area')
        p.select_option('#vt-choice','Lake patrol warship')
        click('#vt-practice')
        assert 'Lake patrol warship' in read('#vt-result')
        p.select_option('#vt-choice','Lake monster')
        click('#vt-practice')
        click('#vt-result [data-contact=fight]')
        assert 'Battle joined' in read('#vt-result')
        assert original==ev('JSON.stringify(GCCVoyage.state.voyage)')
        p.select_option('#vt-water','river')
        p.select_option('#vt-choice','Fish, giant pike')
        click('#vt-practice')
        assert 'OSRIC' in read('#vt-result') and 'AC 5' in read('#vt-result'), read('#vt-result')
        p.select_option('#vt-choice','Log jam')
        click('#vt-live')
        assert 'GM selection' in read('#ve-strip') and 'Log jam' in read('#ve-helm-footer')
        assert ev('GCCVoyage.state.voyage.dayNumber===2')
        original=ev('GCCVoyage.state.voyage.stores.rations')
        assert original==560, original
        ev('()=>{GCCFleet.active=JSON.parse(JSON.stringify(GCCFleet.active));GCCVoyage.restoreShip(GCCFleet.active)}')
        check_layout('pending obstacle reloaded')
        assert p.is_visible('[data-contact=detour]') and not p.is_visible('#vh-until')
        click('[data-contact=detour]')
        assert ev('!GCCVoyage.state.voyage.pendingEncounter && GCCVoyage.state.voyage.dayNumber===2')
        assert original==ev('GCCVoyage.state.voyage.stores.rations')
        print('resolved',read('#ve-feedback'))
        click('#vh-gm')
        p.select_option('#vt-choice','Fish, giant pike')
        click('#vt-live')
        saved=ev('JSON.stringify(GCCVoyage.state.voyage.pendingEncounter.greyhawk.profile)')
        ev('()=>{GCCFleet.active=JSON.parse(JSON.stringify(GCCFleet.active));GCCVoyage.restoreShip(GCCFleet.active)}')
        assert saved==ev('JSON.stringify(GCCVoyage.state.voyage.pendingEncounter.greyhawk.profile)')
        assert 'AC 5' in read('#ve-helm-footer') and '6 encountered' in read('#ve-helm-footer')
        print('saved OSRIC contact',read('#ve-helm-footer'))
        click('[data-contact=pass]')
        assert ev('GCCVoyage.state.voyage.dayNumber===3 && GCCVoyage.state.voyage.stores.rations===540')
    elif os.getenv('CONTACT'):
        ev('()=>{Math.random=()=>0.01}')
        click('#vh-until')
        assert ev('GCCVoyage.state.voyage.dayNumber===2 && !!GCCVoyage.state.voyage.pendingEncounter')
        print('contact',read('#ve-helm-footer'))
        assert 'Rhennee barges' in read('#ve-helm-footer')
        assert ev('GCCVoyage.state.voyage.pendingEncounter.count===7')
        click('#ve-helm-footer details summary')
        assert 'Greyhawk d100 2' in read('#ve-helm-footer')
        assert not p.is_visible('#vh-until')
        click('[data-contact=deter]')
        ev('()=>{Math.random=()=>0.69}')
        assert 'Choose a response' not in read('#ve-feedback')
    else:
        p.click('#vh-until')
        p.click('#vh-pause')
        p.wait_for_selector('#vh-pause',state='detached')
        paused=ev('GCCVoyage.state.voyage.dayNumber')
        p.wait_for_timeout(650)
        assert paused==ev('GCCVoyage.state.voyage.dayNumber') and paused>=2
        print('manual pause',paused)
    for i in range(30):
        if ev('GCCVoyage.state.voyage?.finished'):
            break
        click('#vh-until')
        p.wait_for_selector('#vh-pause',state='detached',timeout=15000)
        print('stop',read('#ve-feedback'))
    check_layout('end')
    assert 'Nyr Dyv' in read('#ve-strip'),read('#ve-strip')
    assert p.is_visible('#vh-end') and not p.is_visible('#vh-until')
    assert ev("!document.querySelector('.voyage-route') && !!document.querySelector('.voyage-trail')")
    p.set_viewport_size({'width': 390, 'height': 844})
    p.wait_for_timeout(200)
    check_layout('phone')
    assert ev('GCCVoyage.state.voyage.finished')
    assert ev("GCCVoyage.state.voyage.location.port==='Dyvers'")
    click('[data-pc=declare]')
    click('[data-pc=fees]')
    click('[data-pc=market]')
    check_layout('phone market')
    click('[data-vc-sell]')
    assert balance() == 1989 and '139 gp' in read('#ve-feedback')
    click('[data-tab=treasury]')
    for _ in range(5):
        if not p.locator('[data-vf-pending-post]').count():
            break
        click('[data-vf-pending-post]')
        print('settlement', read('#ve-feedback'))
    click('[data-tab=voyage]')
    click('#vh-end')
    click('[data-tab=log]')
    check_layout('archive')
    assert 'Checks & encounters' in read('#ve-log')
    assert ev('GCCFleet.active.availableAt > GCCSession.minute() && GCCSession.minute()===(569*364+6)*1440+480')
    assert balance() == 1904 and '3 posted' in read('#ve-log')
    assert 'Dyvers' in read('#ve-position-dock')
    for tab in ['voyage', 'market', 'treasury', 'route', 'log', 'setup']:
        click('[data-tab=' + tab + ']')
        check_layout(tab)
    assert ev('GCCVoyageMMO.portTime(GCCFleet.active)===GCCFleet.active.availableAt')
    assert departure()[1:3] != ['0','7']
    print('Next departure',departure())
    b.close()
