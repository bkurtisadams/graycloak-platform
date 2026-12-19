// Greyhawk climate lookup. Coordinates are physical map rows, never diagonal hex IDs.
globalThis.GHClimate=(()=>{
  // gcWeather 2.1.0 Greyhawk presets: north latitude, elevation in feet, terrain.
  const sites={
    "Greyhawk City": [35,200,"plains"],
    "Leukish": [35,100,"coast-cold"],
    "Lo Reltarma": [19,100,"coast-warm"],
    "Highport": [27,100,"coast-warm"],
    "Irongate": [23,500,"hills"],
    "Radigast City": [38,100,"coast-cold"],
    "Rel Mord": [34,200,"plains"],
    "Rel Astra": [27,100,"coast-cold"],
    "Riftcrag": [42,200,"hills"],
    "Stoink": [41,200,"forest"],
    "Dorakaa": [45,800,"coast-cold"],
    "Enstad": [32,800,"forest"],
    "Chendl": [40,600,"plains"],
    "Tenh": [46,1600,"hills"],
    "Saltmarsh": [21,10,"coast-warm"],
    "Highfolk": [40,2000,"mountains"],
    "Hommlet": [33,250,"hills"],
    "Verbobonc": [34,300,"plains"],
    "Dyvers": [35,180,"coast-cold"],
    "Mitrik": [37,300,"forest"],
    "Loftwick": [22,2800,"mountains"],
    "Orlane": [30,100,"swamp"],
    "Steading of the Hill Giants": [24,3200,"mountains"],
    "Glacial Rift of the Frost Giant Jarl": [22,12500,"mountains"],
    "Hall of the Fire Giants": [18,6400,"mountains"],
    "Amedio Jungle": [15,100,"jungle"],
    "Port Toli": [18,50,"coast-warm"],
    "Sulward": [19,50,"coast-warm"],
    "Ullakind": [35,500,"plains"],
    "Edgefield": [34,500,"plains"],
    "Pitchfield": [24,6000,"mountains"],
    "Gryrax": [24,100,"coast-warm"],
    "Pontylver": [23,100,"coast-warm"],
    "Rushmoors / Grandwood Forest": [30,150,"swamp"],
    "Crockport": [40,200,"plains"],
    "Spinecastle": [40,200,"plains"],
    "Exag": [46,3000,"mountains"],
    "Kelten": [52,100,"hills"],
    "Knudje": [51,5000,"mountains"],
    "Land of Black Ice": [57,50,"rough"],
    "Icy Sea": [54,50,"sea-cold"],
    "The Forgotten City": [11,0,"dust"]
  };
  const aliases={'Moathouse':'Hommlet','The Moathouse':'Hommlet','City of Greyhawk':'Greyhawk City','Ullakand':'Ullakind','Rushmoors':'Rushmoors / Grandwood Forest',
    'Grandwood Forest':'Rushmoors / Grandwood Forest','Forgotten City':'The Forgotten City'};
  // Dragon #68, right-hand map parallels. Interpolate between printed rows.
  const parallels=[[2,54],[11,50],[23,45],[34,40],[46,35],[58,30],[69,25],[72,24],[81,20],[93,15]];
  function latitude(col,row){
    const y=row+1+(col&1)/2;
    let i=1;
    while(i<parallels.length-1&&y>parallels[i][0])i++;
    const [a,n]=parallels[i-1],[b,m]=parallels[i];
    return Math.round(10*(n+(y-a)*(m-n)/(b-a)))/10;
  }
  // Estimated local relief where the map supplies no measured elevation.
  const heights={plains:300,rough:700,forest:500,hills:1500,mountains:5000,desert:600,
    jungle:200,swamp:100,'cold marsh':100,dust:100,'coast-cold':50,'coast-warm':50};
  const names=new Map();
  function zone(col,row,water){
    const k=col+','+row+','+water;
    if(names.has(k))return names.get(k);
    let closest,dist=Infinity;
    for(const n of globalThis.GCCWorldNames?.all()||[]){
      if(n.kind==='realm'||(!water&&n.kind==='water'))continue;
      const [x,y]=n.at;
      const d=Math.hypot((x-col)*0.866,y-row-(col&1)/2)+(water&&n.kind!=='water'?4:0);
      if(d<dist&&d<=({xs:4,sm:5,md:7,lg:10,xl:13}[n.size]||6)){
        dist=d;closest=n.name.replace(/\s+/g,' ');
      }
    }
    // Fill gaps in the gazetteer with fixed 10-by-10 hex districts.
    const region=closest||'District '+String.fromCharCode(65+Math.floor(col/10))+(1+Math.floor(row/10));
    names.set(k,region);
    return region;
  }
  function resolve({col,row,terrain,site,elevation,cell}){
    if(!Number.isInteger(col)||!Number.isInteger(row))throw RangeError('Expected a world hex');
    let region=zone(col,row,String(terrain).startsWith('water'));
    const key=aliases[site]||site;
    const preset=Object.hasOwn(sites,key)?sites[key]:null;
    let lat=preset?.[0]??latitude(col,row);
    let t=String(terrain||'plains').toLowerCase();
    if(site==='Hommlet'||site==='Moathouse'||site==='The Moathouse')region='Kron Hills';
    if(t.startsWith('water')){
      const inland=t==='water_inland_sea'||t==='water_fresh'||region==='Nyr Dyv';
      t=(t==='water_coastal'?'coast-':'sea-')+(lat<30&&!inland?'warm':'cold');
    }else if(preset)t=preset[2];
    else if(region==='Sea of Dust'&&['desert','barrens','clear','plains'].includes(t))t='dust';
    else if(t==='swamp'&&lat>=45)t='cold marsh';
    else t=({conifer:'forest',hardwood:'forest',forest_hills:'hills',barrens:'rough',clear:'plains'})[t]||t;
    if(!Object.hasOwn(GHWeatherTables.terrain,t))t='plains';
    const yecha=region==='Yecha Hills'&&t==='hills';
    const known=Number.isFinite(elevation)?elevation:preset?.[1];
    const feet=known??(yecha?3000:heights[t]??0);
    // Project both scales onto the same plane, in 30-mile units.
    // These neighbouring sites share one observation point even in the town UI.
    let x=col*Math.sqrt(3)/2,y=row+(col&1)/2;
    if(key==='Hommlet'){
      // Hommlet axial (-171,67) relative to the (70,50) map anchor.
      x=52.9*Math.sqrt(3)/2;y=48.15;
    }else if(cell&&Number.isFinite(cell.Q)&&Number.isFinite(cell.R)){
      const c=globalThis.GCCSubhexData?.parentCenterAxial?.(col,row);
      if(c){
        const dq=cell.Q-c.Q;
        x+=dq*Math.sqrt(3)/20;
        y+=(cell.R-c.R+dq/2)/10;
      }
    }
    return {weatherX:x,weatherY:y,region,latitude:lat,elevation:feet,terrain:t,estimated:known==null,site:preset?site:null};
  }
  function at(cell){
    const D=window.GCCSubhexData;
    const o=cell&&D?.ownerOf(cell.Q,cell.R);
    const col=o?.col??state.partyCol,row=o?.row??state.partyRow;
    const base=getHexTerrain(col,row);
    const sub=o&&D.getSubhex(cell.Q,cell.R,base);
    const feature=o&&D.getCellFeature(cell.Q,cell.R);
    const ov=o&&D.peekOverride(cell.Q,cell.R);
    const site=feature?.name||(o&&nativeSite(cell.Q,cell.R)?.name);
    const center=!site&&D?.parentCenterAxial(col,row);
    const landmark=!site&&(!cell||center&&center.Q===cell.Q&&center.R===cell.R)?window.GCCLandmarks?.getByHex(col,row):null;
    return resolve({col,row,cell:o?cell:null,terrain:cell?.t||sub?.terrain||base,site:site||landmark?.name,
      elevation:feature?.elevation??ov?.elevation??landmark?.elevation});
  }
  return {resolve,latitude,at};
})();
