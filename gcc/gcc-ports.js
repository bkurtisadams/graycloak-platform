// One catalogue for Ships, the map route builder and cargo. Positions remain map-owned.
(function(root){
  'use strict';
  // sizeMod mirrors the AD&D trade notion of port-size modifiers. The buy/sell
  // multipliers are campaign-facing defaults, not Firestore schema.
  const PORT_MARKETS = {
    'City of Greyhawk': { rank:'Trade Power', sizeMod:2, customsPct:8, moorageNote:'Busy river/lake trade hub.', buy:{ primitive:1.05, consumer:.95, comfort:.95, fine:.95, precious:1.10 }, sell:{ primitive:1.10, consumer:1.05, comfort:1.08, fine:1.12, precious:1.20 } },
    'Dyvers':           { rank:'Major Port',  sizeMod:2, customsPct:7, moorageNote:'Major Nyr Dyv entrepot.',     buy:{ primitive:.95, consumer:.95, comfort:.98, fine:1.00, precious:1.12 }, sell:{ primitive:1.05, consumer:1.08, comfort:1.10, fine:1.14, precious:1.18 } },
    'Verbobonc':        { rank:'Port',        sizeMod:1, customsPct:6, moorageNote:'Velverdyva river market.',    buy:{ primitive:.95, consumer:1.00, comfort:.98, fine:1.05, precious:1.18 }, sell:{ primitive:1.04, consumer:1.05, comfort:1.08, fine:1.12, precious:1.20 } },
    'Leukish':          { rank:'Port',        sizeMod:1, customsPct:7, moorageNote:'Nyr Dyv eastern trade.',      buy:{ primitive:.98, consumer:1.00, comfort:1.03, fine:1.04, precious:1.15 }, sell:{ primitive:1.02, consumer:1.06, comfort:1.08, fine:1.14, precious:1.22 } },
    'Hardby':           { rank:'Port',        sizeMod:1, customsPct:9, moorageNote:'Woolly Bay and river traffic.',buy:{ primitive:1.00, consumer:1.05, comfort:1.05, fine:1.08, precious:1.18 }, sell:{ primitive:1.18, consumer:1.12, comfort:1.12, fine:1.15, precious:1.24 } },
    'Safeton':          { rank:'Minor Port',  sizeMod:0, customsPct:8, moorageNote:'Wild Coast market.',          buy:{ primitive:.92, consumer:1.05, comfort:1.10, fine:1.14, precious:1.25 }, sell:{ primitive:1.12, consumer:1.10, comfort:1.15, fine:1.18, precious:1.28 } },
    'Fax':              { rank:'Minor Port',  sizeMod:0, customsPct:8, moorageNote:'Coastal stop.',               buy:{ primitive:.94, consumer:1.04, comfort:1.08, fine:1.12, precious:1.25 }, sell:{ primitive:1.10, consumer:1.10, comfort:1.12, fine:1.18, precious:1.26 } },
    'Port Elredd':      { rank:'Minor Port',  sizeMod:0, customsPct:8, moorageNote:'Optional Wild Coast port.',    buy:{ primitive:.94, consumer:1.05, comfort:1.10, fine:1.12, precious:1.25 }, sell:{ primitive:1.12, consumer:1.10, comfort:1.12, fine:1.18, precious:1.28 } },
    'Nessermouth':      { rank:'Anchorage',   sizeMod:-1,customsPct:5, moorageNote:'Small river mouth market.',    buy:{ primitive:.90, consumer:1.10, comfort:1.15, fine:1.22, precious:1.35 }, sell:{ primitive:1.00, consumer:1.08, comfort:1.12, fine:1.18, precious:1.30 } },
    'Rel Mord':         { rank:'Major Port',  sizeMod:2, customsPct:9, moorageNote:'Large inland capital market.',buy:{ primitive:1.00, consumer:.95, comfort:.98, fine:.98, precious:1.05 }, sell:{ primitive:1.12, consumer:1.08, comfort:1.10, fine:1.14, precious:1.22 } },
    'Gradsul':          { rank:'Trade Power', sizeMod:2, customsPct:10, moorageNote:'Great Keoish sea port.',      buy:{ primitive:.98, consumer:.92, comfort:.94, fine:.96, precious:.98 }, sell:{ primitive:1.25, consumer:1.15, comfort:1.15, fine:1.18, precious:1.26 } }
  };

  const DEFAULT_WATER = {
    "City of Greyhawk":'lake', "Dyvers":'lake', "Leukish":'lake',
    "Verbobonc":'river', "Nessermouth":'river',
    "Gradsul":'openWater',
  };
  const key='gcc.voyage.portHexes.v1';
  function placements(){
    try{
      const value=JSON.parse(localStorage.getItem(key)||'{}');
      if(value && typeof value==='object' && !Array.isArray(value))return value;
    }catch{}
    return {};
  }
  function water(name){return Object.hasOwn(DEFAULT_WATER,name)?DEFAULT_WATER[name]:'coastal';}
  function valid(h){return h && Number.isInteger(h.col)&&Number.isInteger(h.row)&&h.col>=0&&h.col<146&&h.row>=0&&h.row<97;}
  function label(h){
    const k=145-h.col,n=1+Math.floor(k/26);
    return String.fromCharCode(65+k%26)+(n===1?'':n)+'-'+(h.row+1+(k?Math.floor(k/2)+1:0));
  }
  // Scene pages have no map canvas. Use the same printed grid bounds there.
  function mapped(id){
    const m=/^([A-Z])([2-6]?)-(\d+)$/.exec(id);
    if(!m)return false;
    const k=(Number(m[2]||1)-1)*26+m[1].charCodeAt(0)-65;
    return valid({col:145-k,row:Number(m[3])-1-(k?Math.floor(k/2)+1:0)});
  }
  function list(placed=placements(),landmarks=root.GCCLandmarks){
    const names=new Set([...Object.keys(PORT_MARKETS),...Object.keys(placed)]);
    for(const [,lm] of landmarks?.all?.()||[])if(lm?.isPort && lm.name)names.add(lm.name);
    const result=[];
    for(const name of names){
      const lm=landmarks?.getByName?.(name);
      const located=lm?.id && (typeof root.darleneToInternal==='function'?valid(root.darleneToInternal(lm.id)):mapped(lm.id));
      if(!name.trim()||(!located&&!valid(placed[name])))continue;
      const hex=located?lm.id:label(placed[name]);
      result.push({name,hex,water:water(name),market:Object.hasOwn(PORT_MARKETS,name)?PORT_MARKETS[name]:null,
        source:located?'landmark':'placed'});
    }
    return result.sort((a,b)=>a.name.localeCompare(b.name));
  }
  root.GCCPorts={key,markets:PORT_MARKETS,placements,list,water};
})(globalThis);
