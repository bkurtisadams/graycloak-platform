"""V14 isolated Chromium playthrough. Run from gcc with Python Playwright and Chromium installed.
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
    p.route('http://localhost/ui', lambda r: r.fulfill(content_type='text/html', body='<style>' + css + '</style><button id="btn-voyage">Voyage</button><div id="toast"></div>'))
    p.goto('http://localhost/ui')
    p.add_script_tag(content='let _tt;' + html[html.index('function showToast(msg)'):].split('\n}')[0] + '\n}')
    ev = p.evaluate
    read = p.inner_text
    p.on('dialog', lambda d: d.accept())
    p.add_script_tag(content="window.state={hexData:{}};window.GCCSession={campaign:()=> 'demo',minute:()=>0};window.GRID_COLS=146;window.GRID_ROWS=97;window.hexCenterDisplay=(c,r)=>({x:c*10,y:r*10});window.mapToStage=(x,y)=>({x,y});")
    for fn in ['darleneToInternal', 'hexIdStr', 'darleneColLabel', 'darleneDiagonal', 'waterTypeAtHex', 'shipStepAt', 'findShipPath', 'getHexTerrain', 'ghDateAdd', 'ghDateFromAbs']:
        src = html[html.index('function ' + fn + '('):]
        end = '}\n' if fn == 'hexIdStr' else '\n}'
        p.add_script_tag(content=src[:src.index(end) + len(end)])
    for n in ['landmarks', 'regions', 'terrain', 'world-rivers', 'world-roads', 'paths', 'seafaring', 'time', 'weather', 'weather-tables', 'land-weather', 'climate', 'voyage-mmo', 'ship-stores', 'ports', 'ship-economy', 'voyage', 'finance', 'voyage-finance', 'voyage-cargo']:
        p.add_script_tag(path='gcc-' + n + '.js')
    ev('()=>{window.GH_CALENDAR=GHWeatherTables;Math.random=()=>0.69}')
    ev("()=>{const asset={name:'Surprise',type:'ship',id:'s',linkedVentureId:'v',location:'Verbobonc',conditionPct:100};window.GCCFleet={active:{asset,setup:{ship:'merchantman',complement:20,capt:'Hale',sday:7,smonth:0,syear:569}},blocked:()=>false,mount:()=>{},html:()=>'',scope:()=>':test',captureSetup:()=>{},flush:async()=>true,save(){\n   const ship=this.active;\n   ship.asset=GCCFinance.findAsset('s');\n   ship.voyage=GCCVoyage.state.voyage;\n   ship.routeLegs=GCCVoyage.state.routeLegs;\n },economyChanged(){\n   this.active.economy=GCCShipEconomy.snapshot(this.active.asset,GCCFinance.getState(),GCCVoyageCargo.getStore());\n   this.save();\n },otherPurchases:()=>0};GCCFinance.shipScope(':test',asset);GCCVoyageFinance.shipScope(':test',asset);GCCVoyageCargo.shipScope(':test');GCCVoyage.enter();GCCVoyage.restoreShip(GCCFleet.active)}")

    def click(s):
        p.locator(s).first.click()
        p.wait_for_timeout(240)

    def check_layout(name):
        assert not errors, errors
        assert ev("()=>[...document.querySelectorAll('#voyage-panel, #voyage-panel .ve-pane.active, #ve-helm-footer')].every(el=>el.scrollWidth<=el.clientWidth+1)"), name
        print(name, read('#ve-position-dock').replace('\n', ' '))

    def balance():
        return ev('GCCFinance.getState().ventures[0].treasuryGp')
    click('[data-tab=setup]')
    p.select_option('#ve-ship', 'merchantman')
    p.fill('#ve-complement', '20')
    p.fill('#ve-capt', 'Hale')
    p.fill('#ve-syear', '569')
    p.fill('#ve-sday', '7')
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
    click('#ve-start')
    check_layout('sail')
    click('#vh-advance')
    click('[data-tab=market]')
    assert p.is_disabled('[data-vc-sell]')
    click('[data-tab=voyage]')
    for i in range(7):
        if ev('GCCVoyage.state.voyage?.finished') or not p.is_visible('#vh-advance7'):
            break
        click('#vh-advance7')
        p.wait_for_timeout(440)
        if p.locator('dialog[open]').count():
            print(read('dialog[open]')[:350])
            break
    check_layout('end')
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
    assert balance() == 1904 and '3 posted' in read('#ve-log')
    assert 'Dyvers' in read('#ve-position-dock')
    for tab in ['voyage', 'market', 'treasury', 'route', 'log', 'setup']:
        click('[data-tab=' + tab + ']')
        check_layout(tab)
    b.close()
