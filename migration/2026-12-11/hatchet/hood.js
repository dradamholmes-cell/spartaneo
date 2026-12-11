(() => {
  'use strict';
  const W=1200,H=520,Z=15,API='/_hatchet-coop';
  const DEFAULT_SOUNDCLOUD='https://soundcloud.com/immortalhatchet';
  const TOWERS={
    guard:{name:'GUARD',cost:45,cap:4,range:130,damage:23,cooldown:.54,upgrade:35,sprite:'tower',color:'#ff69a9',info:'Fast. Stops one Opp at a time.'},
    sniper:{name:'SNIPER',cost:85,cap:2,range:265,damage:82,cooldown:1.55,upgrade:55,sprite:'sniper',color:'#7bd9ff',info:'Shoots far. Great against tanks.'},
    pulse:{name:'PULSE',cost:95,cap:2,range:155,damage:25,cooldown:1.55,upgrade:60,sprite:'pulse',color:'#ffe080',splash:72,slow:1.2,info:'Hits groups and slows them down.'}
  };
  const $=id=>document.getElementById(id), canvas=$('field'),ctx=canvas.getContext('2d');
  const stage=$('stage'), menu=$('menu'), pauseLayer=$('pause-layer'), resultLayer=$('result-layer');
  const noticeEl=$('center-notice');
  const chapters=['THE BLOCK','RIVER RUN','DOWNTOWN','NIGHT SHIFT','LAST STAND'];
  const offsets=[[0,0],[.0018,-.0018],[-.002,.002],[.0015,.002],[-.0015,-.002]];
  const chapterName=()=>chapters[(campaign.chapter-1)%chapters.length]+' · DISTRICT '+campaign.chapter;
  const defaultCity={lat:38.2527,lon:-85.7585,label:'Louisville, Kentucky'};
  const assets={};
  for(const [key,file] of Object.entries({tower:'tower.png',sniper:'tower-sniper.png',pulse:'tower-pulse.png',opp:'opp.png',tank:'opp-tank.png',barricade:'barricade.svg',city:'hatchet-hood-backdrop.jpg',building1:'building-1.png',building2:'building-2.png'})){
    const img=new Image();img.src=file;assets[key]=img;
  }
  const sfxDefault={click:'click_001.ogg',build:'confirmation_001.ogg',launch:'missile_launch.ogg',intercept:'missile_intercept.ogg',alarm:'threat_alarm.ogg',city_hit:'city_impact.ogg',victory:'forceField_000.ogg',defeat:'error_001.ogg'};
  const defaultSpriteFiles={opp:'opp.png',tank:'opp-tank.png',guard:'tower.png',sniper:'tower-sniper.png',pulse:'tower-pulse.png'};
  const defaultNames={opp:'OPP',tank:'TANK',guard:'GUARD',sniper:'SNIPER',pulse:'PULSE'};
  let kp={title:"Hatchet's Hood Hero",slots:{},names:{},branding:{}}, music=null, muted=false, lastNotice=0, lastCitySearch=0;
  let radioOpen=false,radioUrl=DEFAULT_SOUNDCLOUD;
  const lastSound={};
  const saveKey='hatchet-hood-hero-campaign-v2';
  let campaign={chapter:1,phase:'towers'};
  try {campaign={...campaign,...JSON.parse(localStorage.getItem(saveKey)||'{}')};}catch{}
  campaign.chapter=Math.max(1,Math.floor(Number(campaign.chapter)||1));
  let city={...defaultCity}, tiles=new Map(), roads=[], roadPath=[], roadReal=false,roadGraph=null,roadKeys=[];
  let mapStyle='streets';try{if(localStorage.getItem('hood-map-style')==='satellite')mapStyle='satellite';}catch{}
  let mode='menu',style=0,paused=false,buildSelected=true,bombSelected=false,barricadeSelected=false,selectedTowerType='guard',upgradeTarget=null;
  let game={wave:0,maxWaves:6,health:9,cash:170,bomb:0,towers:[],barricades:[],squads:[],routes:[],enemyBase:{hp:350,maxHp:350,cool:0},enemies:[],shots:[],fx:[],missiles:[],interceptors:[],spawns:0,spawnClock:0,waveClock:0,kills:0,elapsed:0,stage:'campaign',siege:false,siegeClock:0};
  let lastTime=0,raf=0,room=null,roomTimer=0,remoteSeq=0,commandSeq=0,remoteCommands=[];
  let vs=null,resultState=null,roomChoice='coop';
  const isVs=()=>game.stage==='vs'&&!!vs;
  const isAttacker=role=>isVs()&&role===vs.attackerRole;
  const isDefender=role=>isVs()&&role!==vs.attackerRole;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const rand=(a,b)=>a+Math.random()*(b-a);
  const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const pts=(lat,lon,z=Z)=>({x:(lon+180)/360*256*2**z,y:(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2*256*2**z});
  const districtCenter=()=>{if((mode!=='towers'&&!(mode==='result'&&!stage.classList.contains('missile')))||game.stage!=='campaign')return city;const n=campaign.chapter-1,base=offsets[n%offsets.length],ring=Math.floor(n/offsets.length);return{lat:city.lat+base[0]+Math.sin(n*2.4)*ring*.0025,lon:city.lon+base[1]+Math.cos(n*2.4)*ring*.0025};};
  const centerWorld=()=>{const c=districtCenter();return pts(c.lat,c.lon);};
  const toScreen=(lat,lon)=>{const p=pts(lat,lon),c=centerWorld();return{x:p.x-c.x+W/2,y:p.y-c.y+H/2};};
  const save=()=>{try{localStorage.setItem(saveKey,JSON.stringify(campaign));}catch{}};
  const setText=(id,value)=>{$(id).textContent=value;};
  const announce=(text,time=3000)=>{noticeEl.textContent=text;noticeEl.classList.add('show');lastNotice=performance.now()+time;};
  function playSound(kind){
    if(muted)return;
    const now=performance.now(),gap=kind==='launch'?180:kind==='intercept'?130:kind==='city_hit'?250:0;
    if(now-(lastSound[kind]||0)<gap)return;
    lastSound[kind]=now;
    const custom=kp.slots?.[kind]?.url;
    const url=custom?'/_hatchet-kp'+custom:'kp-preview/'+(sfxDefault[kind]||sfxDefault.click);
    const a=new Audio(url);a.volume=kind==='city_hit'?0.55:0.38;a.playbackRate=rand(.94,1.06);a.play().catch(()=>{});
  }
  function startMusic(){
    if(muted||mode==='menu'||radioOpen)return;
    const custom=kp.slots?.music?.url;
    const url=custom?'/_hatchet-kp'+custom:'kp-preview/music_experiment_g.ogg';
    if(!music||music.dataset.url!==url){if(music)music.pause();music=new Audio(url);music.dataset.url=url;music.loop=true;music.volume=.28;}
    music.play().catch(()=>{});
  }
  async function loadKP(){
    try{
      const r=await fetch('/_hatchet-kp/config',{cache:'no-store'});
      if(!r.ok)return;
      const next=await r.json();kp={title:next.title||kp.title,slots:next.slots||{},names:next.names||{},branding:next.branding||{}};
      const brand=kp.branding;
      document.documentElement.dataset.hoodTheme=brand.theme||'neon';
      document.documentElement.style.setProperty('--pink',brand.accent||'#ff3f90');
      document.documentElement.style.setProperty('--hot',brand.accent||'#ff3f90');
      document.documentElement.style.setProperty('--hood-background',brand.background||'#140a19');
      setText('brand-tagline',brand.tagline||'IMMORTAL MEANS FOREVER · YOUR CITY. YOUR CALL.');
      for(const kind of Object.keys(defaultSpriteFiles)){
        const key=kind==='guard'?'tower':kind,custom=kp.slots['sprite_'+kind]?.url;
        const url=custom?'/_hatchet-kp'+custom:defaultSpriteFiles[kind];
        if(assets[key].src!==new URL(url,location.href).href)assets[key].src=url;
        if(TOWERS[kind])TOWERS[kind].name=(kp.names[kind]||defaultNames[kind]).toUpperCase();
      }
      if(next.soundcloud&&next.soundcloud!==radioUrl){radioUrl=next.soundcloud;if(radioOpen)renderRadio();}
      document.title=kp.title;setText('game-title',kp.title.toUpperCase());setText('menu-title',kp.title.toUpperCase());
      const art=kp.slots?.art?.url;
      const cover=art?'/_hatchet-kp'+art:'hatchet-hood-backdrop.jpg';
      const shade=brand.background||'#140a19';
      menu.style.backgroundImage='linear-gradient(90deg,'+shade+'eb,'+shade+'cc 55%,'+shade+'dc),url("'+cover+'")';
      const skyline=kp.slots?.skyline?.url,skylineUrl=skyline?'/_hatchet-kp'+skyline:'hatchet-hood-backdrop.jpg';
      if(assets.city.src!==new URL(skylineUrl,location.href).href)assets.city.src=skylineUrl;
      $('city-glow').style.backgroundImage='linear-gradient(0deg,#09050fee 0%,#210b2699 40%,#12071555 100%),url("'+skylineUrl+'")';
      updateHud();if(mode!=='menu')startMusic();
    }catch{}
  }
  async function soundcloudPlayer(url){
    const fallback='https://w.soundcloud.com/player/?url='+encodeURIComponent(url)+'&color=%23ff3f90&auto_play=false&show_comments=false&show_user=true';
    try{
      const response=await fetch('https://soundcloud.com/oembed?format=json&url='+encodeURIComponent(url),{cache:'force-cache'});
      if(!response.ok)return fallback;
      const data=await response.json();
      const parsed=new DOMParser().parseFromString(data.html||'','text/html');
      const src=parsed.querySelector('iframe')?.getAttribute('src');
      const player=new URL(src);
      if(player.protocol==='https:'&&player.hostname==='w.soundcloud.com'){
        player.searchParams.set('color','#ff3f90');player.searchParams.set('auto_play','false');
        player.searchParams.set('show_comments','false');return player.href;
      }
    }catch{}
    return fallback;
  }
  async function renderRadio(){
    const wanted=radioUrl;
    $('radio-link').href=wanted;
    const player=await soundcloudPlayer(wanted);
    if(radioOpen&&radioUrl===wanted)$('radio-player').src=player;
  }
  function closeRadio(){
    radioOpen=false;$('radio-panel').hidden=true;$('radio-player').src='about:blank';
    $('radio-btn').setAttribute('aria-expanded','false');if(!muted)startMusic();
  }
  function toggleRadio(){
    if(radioOpen){closeRadio();return;}
    radioOpen=true;$('radio-panel').hidden=false;$('radio-btn').setAttribute('aria-expanded','true');
    if(music)music.pause();renderRadio();
  }
  function setCity(next){
    city={lat:clamp(Number(next.lat),-85,85),lon:clamp(Number(next.lon),-180,180),label:String(next.label||'Your city').slice(0,70)};
    $('city-input').value=city.label;
    if(mapStyle==='satellite'&&!hasImageryCoverage()){mapStyle='streets';try{localStorage.setItem('hood-map-style',mapStyle);}catch{}updateMapUI();}
    setText('city-status',city.label+(hasImageryCoverage()?' · streets + USGS satellite available':' · streets available'));
    tiles.clear();roads=[];roadPath=[];roadReal=false;roadGraph=null;roadKeys=[];
  }
  function hasImageryCoverage(){return city.lat>=24&&city.lat<=50&&city.lon>=-125&&city.lon<=-66;}
  function updateMapUI(){
    setText('map-btn','MAP: '+(mapStyle==='satellite'?'SATELLITE':'STREETS'));
    $('street-credit').hidden=mapStyle==='satellite';$('sat-credit').hidden=mapStyle!=='satellite';
  }
  function tileFor(x,y,source=mapStyle){
    const key=source+':'+x+','+y;
    if(!tiles.has(key)){
      const img=new Image();img.referrerPolicy='strict-origin-when-cross-origin';img.failed=false;img.onerror=()=>{img.failed=true;};
      img.src=source==='satellite'
        ?'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/'+Z+'/'+y+'/'+x
        :'https://tile.openstreetmap.org/'+Z+'/'+x+'/'+y+'.png';
      tiles.set(key,img);
    }
    return tiles.get(key);
  }
  function drawMap(){
    ctx.fillStyle='#27343b';ctx.fillRect(0,0,W,H);
    const c=centerWorld(),sx=Math.floor((c.x-W/2)/256),sy=Math.floor((c.y-H/2)/256);
    for(let x=sx;x<sx+6;x++)for(let y=sy;y<sy+4;y++){
      let img=tileFor(x,y),px=x*256-c.x+W/2,py=y*256-c.y+H/2;
      if(mapStyle==='satellite'&&img.failed)img=tileFor(x,y,'streets');
      if(img.complete&&img.naturalWidth)ctx.drawImage(img,px,py,256,256);
    }
    ctx.fillStyle=mapStyle==='satellite'?'#07091455':'#07091482';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#24071d22';for(let y=0;y<H;y+=6)ctx.fillRect(0,y,W,1);
  }
  function routeFromRoads(ways){
    const nodes=new Map(),edges=new Map();
    for(const way of ways){
      if(!way.tags?.highway||!Array.isArray(way.geometry))continue;
      const points=way.geometry.map(p=>toScreen(p.lat,p.lon)).filter(p=>p.x>-180&&p.x<W+180&&p.y>-180&&p.y<H+180);
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],ak=Math.round(a.x/3)+','+Math.round(a.y/3),bk=Math.round(b.x/3)+','+Math.round(b.y/3);
        nodes.set(ak,a);nodes.set(bk,b);if(!edges.has(ak))edges.set(ak,[]);if(!edges.has(bk))edges.set(bk,[]);
        const d=length(a,b);if(d<100) {edges.get(ak).push([bk,d]);edges.get(bk).push([ak,d]);}
      }
    }
    roads=ways.filter(w=>w.tags?.highway&&Array.isArray(w.geometry)).slice(0,250).map(w=>w.geometry.map(p=>toScreen(p.lat,p.lon)));
    if(nodes.size<12)return [];
    let targetKey='',best=Infinity;
    for(const [k,p] of nodes){const d=Math.hypot(p.x-W*.62,p.y-H*.53);if(d<best){best=d;targetKey=k;}}
    const distances=new Map([[targetKey,0]]),previous=new Map(),queue=[[targetKey,0]];
    while(queue.length){queue.sort((a,b)=>a[1]-b[1]);const [key,d]=queue.shift();if(d!==distances.get(key))continue;
      for(const [next,cost] of edges.get(key)||[]){const nd=d+cost;if(nd<(distances.get(next)??Infinity)){distances.set(next,nd);previous.set(next,key);queue.push([next,nd]);}}
    }
    let start='',score=-Infinity;
    for(const [k,d] of distances){const p=nodes.get(k);if(p.x<W*.48&&p.x>-100&&p.y>40&&p.y<H-40){const s=d+(W/2-p.x)*.25;if(s>score){score=s;start=k;}}}
    if(!start)return [];
    const keys=[];let at=start;while(at){keys.push(at);at=previous.get(at);if(keys.length>500)break;}
    if(keys.length<8)return [];
    roadGraph={nodes,edges,start,target:targetKey,blocked:new Set()};roadKeys=keys;
    return keys.map(key=>nodes.get(key));
  }
  const edgeKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
  function reroute(blocked){
    if(!roadGraph)return null;
    const {nodes,edges,start,target}=roadGraph,dist=new Map([[start,0]]),prev=new Map(),queue=[[start,0]];
    while(queue.length){queue.sort((a,b)=>a[1]-b[1]);const [key,d]=queue.shift();if(d!==dist.get(key))continue;if(key===target)break;
      for(const [next,cost] of edges.get(key)||[]){if(blocked.has(edgeKey(key,next)))continue;const nd=d+cost;if(nd<(dist.get(next)??Infinity)){dist.set(next,nd);prev.set(next,key);queue.push([next,nd]);}}
    }
    if(!dist.has(target))return null;
    const keys=[];for(let at=target;at;at=prev.get(at)){keys.push(at);if(keys.length>700)return null;}keys.reverse();
    return keys.length>=2?keys:null;
  }
  function pointToSegment(point,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);}
  function buildBarricade(x,y){
    if(game.cash<60||game.barricades.length>=2){announce('BARRICADE LIMIT 2 · COST $60',1600);return;}
    if(!roadGraph||roadKeys.length<3){announce('WAIT FOR REAL STREET ROUTING',1500);return;}
    const hit={x,y};let nearest=-1,best=38;
    for(let i=1;i<roadKeys.length-2;i++){const d=pointToSegment(hit,roadPath[i],roadPath[i+1]);if(d<best){best=d;nearest=i;}}
    if(nearest<0){announce('DROP IT ON THE PINK STREET',1600);return;}
    const a=roadKeys[nearest],b=roadKeys[nearest+1],blocked=new Set(roadGraph.blocked);blocked.add(edgeKey(a,b));
    const next=reroute(blocked);if(!next){announce('NO OTHER STREET CONNECTS HERE · TRY ANOTHER BLOCK',2200);return;}
    const old=roadPath;if(!game.routes.length)game.routes=[old];roadGraph.blocked=blocked;roadKeys=next;roadPath=next.map(key=>roadGraph.nodes.get(key));game.routes.push(roadPath);
    game.barricades.push({x:(old[nearest].x+old[nearest+1].x)/2,y:(old[nearest].y+old[nearest+1].y)/2,a,b});game.cash-=60;
    if(game.barricades.length>=2)barricadeSelected=false;
    playSound('build');announce('STREET BLOCKED · NEW OPPS TAKE THE DETOUR',2400);updateHud();
  }
  async function loadRoads(){
    roadGraph=null;roadKeys=[];const center=districtCenter(),lat=center.lat,lon=center.lon,key='hood-roads-'+lat.toFixed(3)+'-'+lon.toFixed(3);
    try{const cached=JSON.parse(localStorage.getItem(key)||'null');if(cached?.ways){const path=routeFromRoads(cached.ways);if(path.length){roadPath=path;roadReal=true;return;}}}catch{}
    const d=.006,bounds=[lat-d,lon-d*1.3,lat+d,lon+d*1.3].map(n=>n.toFixed(4)).join(',');
    const query='[out:json][timeout:15];way["highway"~"^(residential|tertiary|secondary|primary|living_street|unclassified)$"]('+bounds+');out geom;';
    let data=null;
    for(const endpoint of ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']){
      try{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000);
        const r=await fetch(endpoint,{method:'POST',body:new URLSearchParams({data:query}),signal:ctl.signal});
        clearTimeout(timer);if(r.ok){data=await r.json();break;}
      }catch{}
    }
    if(data?.elements?.length){const path=routeFromRoads(data.elements);if(path.length){roadPath=path;roadReal=true;try{localStorage.setItem(key,JSON.stringify({ways:data.elements.slice(0,300)}));}catch{}return;}}
    roadPath=[{x:40,y:430},{x:220,y:420},{x:370,y:310},{x:550,y:320},{x:740,y:280},{x:920,y:350},{x:1030,y:340}];roadReal=false;
    const alt=[{x:410,y:210},{x:605,y:205}],all=[...roadPath,...alt],nodes=new Map(all.map((p,i)=>[String(i),p])),edges=new Map(all.map((_,i)=>[String(i),[]]));
    const link=(a,b)=>{const d=length(all[a],all[b]);edges.get(String(a)).push([String(b),d]);edges.get(String(b)).push([String(a),d]);};
    for(let i=1;i<roadPath.length;i++)link(i-1,i);link(2,7);link(7,8);link(8,4);
    roadGraph={nodes,edges,start:'0',target:'6',blocked:new Set()};roadKeys=roadPath.map((_,i)=>String(i));
    announce('Street routing unavailable; using a training route on the real map.',5000);
  }
  function freshGame(nextMode,kind='campaign'){
    mode=nextMode;paused=false;buildSelected=true;bombSelected=false;barricadeSelected=false;selectedTowerType='guard';upgradeTarget=null;$('tower-panel').hidden=true;
    const baseHp=320+Math.min(420,(campaign.chapter-1)*65);
    game={wave:1,maxWaves:kind==='vs'?1:6+Math.min(3,campaign.chapter-1),health:kind==='vs'?10:9,cash:kind==='vs'?180:170,bomb:0,towers:[],barricades:[],squads:[],routes:[],enemyBase:{hp:baseHp,maxHp:baseHp,cool:0},enemies:[],shots:[],fx:[],missiles:[],interceptors:[],spawns:0,spawnClock:nextMode==='towers'&&kind!=='vs'?5:1.1,waveClock:0,kills:0,elapsed:0,stage:kind,siege:false,siegeClock:0};
    resultState=null;
    stage.classList.toggle('missile',mode==='missiles');
    menu.hidden=true;pauseLayer.hidden=true;resultLayer.hidden=true;$('coop-layer').hidden=true;
    $('tower-btn').hidden=mode!=='towers';$('sniper-btn').hidden=mode!=='towers';$('pulse-btn').hidden=mode!=='towers';$('barricade-btn').hidden=mode!=='towers'||kind==='vs';$('squad-btn').hidden=mode!=='towers'||kind==='vs';
    setText('hud-mode',mode==='towers'?'STREETS':'SKYLINE');
    setText('controls-hint',mode==='towers'?'HOLD YOUR HQ · BLOCK STREETS · SEND SQUADS TO THE OPP BASE':'CLICK SKY TO FIRE INTERCEPTOR · B FOR BOMB');
    setText('run-label',kind==='vs'?'VS · ROUND '+vs.round+' / 2 · '+room.code:chapterName());
    if(mode==='towers'){
      if(kind==='vs'&&roadPath.length>1)announce('ROUND '+vs.round+' · DEFEND OR SEND OPPS',3000);
      else{roadPath=[];roads=[];loadRoads().then(()=>{if(mode==='towers')announce('HOLD THE HQ · SEND SQUADS TO CRACK THEIR BASE',5000);});}
    }
    else announce('MISSILES INBOUND · CLICK TO INTERCEPT',3000);
    startMusic();playSound('alarm');updateHud();
  }
  function finishVsRound(){
    if(!isVs()||mode==='result')return;
    const damage=10-Math.max(0,game.health);
    vs.scores[vs.attackerRole]=damage;
    const final=vs.round===2;
    const winner=vs.scores.host===vs.scores.guest?'DRAW':vs.scores.host>vs.scores.guest?'HOST WINS':'GUEST WINS';
    resultState={kicker:final?'MATCH COMPLETE':'HALFTIME · SWAP SIDES',title:final?winner:'SWAP SIDES',copy:final?'HOST '+vs.scores.host+' DAMAGE · GUEST '+vs.scores.guest+' DAMAGE':'ROUND 1: '+damage+' DAMAGE. Now trade attack and defense.',next:!final};
    mode='result';resultLayer.hidden=false;
    if(music)music.pause();playSound(final?'victory':'alarm');
    showResult();sendState();
  }
  function showResult(){
    if(!resultState)return;
    setText('result-kicker',resultState.kicker);setText('result-title',resultState.title);setText('result-copy',resultState.copy);
    $('next-btn').hidden=!resultState.next||room?.role==='guest';
    if(resultState.next)setText('next-btn','START ROUND 2');
    $('retry-btn').hidden=true;
  }
  function endGame(won){
    if(mode==='menu')return;
    if(isVs()){finishVsRound();return;}
    const finished=mode;mode='result';resultLayer.hidden=false;
    if(music)music.pause();
    playSound(won?'victory':'defeat');
    setText('result-kicker',won?'MISSION COMPLETE':'THE OPPS BROKE THROUGH');
    setText('result-title',won?finished==='towers'?'HOOD SECURED':'SKYLINE SAVED':'RUN IT BACK');
    setText('result-copy',won?finished==='towers'?'Your HQ held and your squads took the Opp base. Defend this district’s skyline next.':'District secured. The next fight moves to a new part of your city.':'Guard your HQ, reroute the rush, and send squads to break the Opp base.');
    if(won&&game.stage==='campaign'){
      if(finished==='towers')campaign.phase='missiles';
      else{campaign.chapter++;campaign.phase='towers';}
      save();
    }
    $('next-btn').hidden=!won;
    setText('next-btn',finished==='towers'?'DEFEND THE SKYLINE':'NEXT CHAPTER');
    if(room?.role==='host')sendState();
  }
  function nextWave(){
    if(isVs())return;
    if(game.wave>=game.maxWaves){
      if(mode==='towers'&&game.enemyBase.hp>0){game.siege=true;game.waveClock=0;game.siegeClock=0;game.cash+=70;announce('FINAL PUSH · RAID THE OPP BASE TO WIN',3800);return;}
      endGame(true);return;
    }
    game.wave++;game.spawns=0;game.spawnClock=4;game.cash+=35;
    announce('WAVE '+game.wave+' IN 4 SECONDS · SPEND YOUR CASH',3300);playSound('alarm');
  }
  function addEnemy(forcedTank){
    const first=roadPath[0]||{x:30,y:H*.5};
    const tier=game.wave+Math.max(0,campaign.chapter-1),roll=Math.random();
    const kind=typeof forcedTank==='boolean'?(forcedTank?'tank':'opp'):tier>=4&&roll<.17?'armored':tier>=2&&roll<.36?'runner':tier>=2&&roll<.58?'tank':'opp';
    const stats={opp:{hp:72,speed:78,damage:1,reward:10},runner:{hp:48,speed:139,damage:1,reward:13},tank:{hp:205,speed:58,damage:2,reward:24},armored:{hp:165,speed:68,damage:2,reward:22}}[kind];
    const hp=Math.round(stats.hp*(1+(tier-1)*.16));
    game.enemies.push({x:first.x,y:first.y,segment:0,route:game.routes.length-1,hp,maxHp:hp,speed:stats.speed+Math.min(24,tier*2),damage:stats.damage,kind,tank:kind==='tank'||kind==='armored',slow:0,reward:stats.reward});
  }
  function addMissile(){
    const x=rand(80,W-80),target=rand(105,W-105);
    game.missiles.push({x0:x,y0:-30,x1:target,y1:H-83,t:0,speed:rand(.085,.12)+game.wave*.008,curve:rand(-110,110),trail:[]});
  }
  function hitEnemy(enemy,damage,weapon='guard'){
    if(enemy.dead)return;
    enemy.hp-=enemy.kind==='armored'&&weapon==='guard'?Math.round(damage*.45):damage;
    if(enemy.hp<=0&&!enemy.dead){enemy.dead=true;game.kills++;game.cash+=enemy.reward||11;game.bomb=clamp(game.bomb+(enemy.tank?18:10),0,100);playSound('intercept');game.fx.push({x:enemy.x,y:enemy.y,r:5,life:.4,color:'#ff5b9e'});}
  }
  function towerStats(tower){
    const base=TOWERS[tower.kind]||TOWERS.guard,level=tower.level||1;
    const stats={...base};
    if(level>1&&tower.path==='power'){
      stats.damage=Math.round(base.damage*(level===2?1.45:2.1));
      if(base.splash)stats.splash=base.splash+(level===2?12:25);
      if(base.slow)stats.slow=base.slow+(level===2?.25:.5);
    }
    if(level>1&&tower.path==='reach'){
      stats.range=Math.round(base.range*(level===2?1.3:1.55));
      stats.cooldown=base.cooldown*(level===2?.9:.8);
    }
    if(level>1&&tower.path==='rapid'){
      stats.cooldown=base.cooldown*(level===2?.72:.5);
      stats.damage=Math.round(base.damage*(level===2?.95:.9));
    }
    return stats;
  }
  function selectTarget(tower,stats){
    const nearby=game.enemies.filter(e=>!e.dead&&length(tower,e)<stats.range);
    if(!nearby.length)return null;
    if(tower.kind==='sniper')return nearby.sort((a,b)=>Number(b.tank)-Number(a.tank)||b.hp-a.hp)[0];
    if(tower.kind==='pulse')return nearby.sort((a,b)=>
      game.enemies.filter(e=>!e.dead&&length(a,e)<stats.splash).length-game.enemies.filter(e=>!e.dead&&length(b,e)<stats.splash).length
    ).at(-1);
    return nearby.sort((a,b)=>b.segment-a.segment||length(b,roadPath[0])-length(a,roadPath[0]))[0];
  }
  function updateTowers(dt){
    if(!game.routes.length)game.routes=[roadPath];
    const waveCount=8+(game.wave-1)*3+Math.min(5,campaign.chapter-1);
    if(!isVs()&&!game.siege&&game.spawns<waveCount){game.spawnClock-=dt;if(game.spawnClock<=0){addEnemy();game.spawns++;game.spawnClock=clamp(1.05-game.wave*.085,.38,1.05);}}
    if(game.siege){game.siegeClock+=dt;if(game.siegeClock>5.5){game.siegeClock=0;addEnemy(Math.random()<.5);game.cash+=20;}}
    for(const enemy of game.enemies){
      if(enemy.dead)continue;
      let move=enemy.speed*dt*(enemy.slow>0?.58:1);enemy.slow=Math.max(0,enemy.slow-dt);
      const path=game.routes[enemy.route]||roadPath;
      while(move>0&&enemy.segment<path.length-1){
        const target=path[enemy.segment+1],d=length(enemy,target);
        if(d<=move+1){enemy.x=target.x;enemy.y=target.y;enemy.segment++;move-=d;}
        else{enemy.x+=(target.x-enemy.x)/d*move;enemy.y+=(target.y-enemy.y)/d*move;move=0;}
      }
      if(enemy.segment>=path.length-1){enemy.dead=true;game.health-=enemy.damage||1;game.fx.push({x:enemy.x,y:enemy.y,r:20,life:.7,color:'#ffcc77'});playSound('city_hit');if(game.health<=0){endGame(false);return;}}
    }
    game.enemies=game.enemies.filter(e=>!e.dead);
    for(const tower of game.towers){
      tower.cool=Math.max(0,tower.cool-dt);
      if(tower.cool>0)continue;
      const stats=towerStats(tower),target=selectTarget(tower,stats);
      if(target){tower.cool=stats.cooldown;game.shots.push({x:tower.x,y:tower.y,target,life:tower.kind==='sniper'?.15:.22,kind:tower.kind,damage:stats.damage,splash:stats.splash||0,slow:stats.slow||0});playSound('launch');}
    }
    for(const shot of game.shots){
      shot.life-=dt;
      if(shot.target&&!shot.target.dead){
        shot.x+=(shot.target.x-shot.x)*clamp(dt*13,0,1);shot.y+=(shot.target.y-shot.y)*clamp(dt*13,0,1);
        if(shot.life<=0){
          if(shot.splash){
            const point={x:shot.target.x,y:shot.target.y};
            for(const enemy of game.enemies)if(!enemy.dead&&length(enemy,point)<=shot.splash){enemy.slow=Math.max(enemy.slow,shot.slow);hitEnemy(enemy,shot.damage,shot.kind);}
            game.fx.push({x:point.x,y:point.y,r:12,life:.36,color:'#ffe080'});
          }else hitEnemy(shot.target,shot.damage,shot.kind);
        }
      }
    }
    game.shots=game.shots.filter(s=>s.life>0);
    if(!isVs())updateSquads(dt);
    if(!isVs()){
      if(game.enemyBase.hp<=0&&game.wave>=game.maxWaves&&game.spawns>=waveCount&&game.enemies.length===0){endGame(true);return;}
      if(!game.siege&&game.spawns>=waveCount&&game.enemies.length===0){game.waveClock+=dt;if(game.waveClock>2)nextWave();}else game.waveClock=0;
    }
  }
  function sendSquad(){
    if(mode!=='towers'||isVs()||roadPath.length<2||game.cash<70||game.squads.length>=5||game.enemyBase.hp<=0)return;
    if(!game.routes.length)game.routes=[roadPath];
    const home=roadPath.at(-1);game.cash-=70;game.squads.push({x:home.x,y:home.y,segment:0,route:game.routes.length-1,hp:95,attackClock:0});
    playSound('build');announce('SQUAD DEPLOYED · RAID THEIR BASE',1400);updateHud();
  }
  function updateSquads(dt){
    if(!game.squads.length)return;
    const base=roadPath[0];game.enemyBase.cool=Math.max(0,game.enemyBase.cool-dt);
    for(const squad of game.squads){
      const route=game.routes[squad.route]||roadPath;let move=100*dt;
      while(move>0&&squad.segment<route.length-1){const target=route[route.length-2-squad.segment],d=length(squad,target);if(d<=move+1){squad.x=target.x;squad.y=target.y;squad.segment++;move-=d;}else{squad.x+=(target.x-squad.x)/d*move;squad.y+=(target.y-squad.y)/d*move;move=0;}}
      squad.attackClock-=dt;
      const foe=game.enemies.find(e=>!e.dead&&length(e,squad)<38);
      if(foe){squad.hp-=dt*(foe.tank?26:17);if(squad.attackClock<=0){hitEnemy(foe,24,'squad');squad.attackClock=.42;}}
      if(length(squad,base)<125&&game.enemyBase.hp>0&&game.enemyBase.cool<=0){squad.hp-=32;game.enemyBase.cool=.7;game.fx.push({x:squad.x,y:squad.y,r:7,life:.3,color:'#ffbd70'});}
      if(squad.segment>=route.length-1){squad.done=true;game.enemyBase.hp=Math.max(0,game.enemyBase.hp-100);game.fx.push({x:base.x,y:base.y,r:18,life:.75,color:'#75ffd1'});playSound('intercept');announce(game.enemyBase.hp?'OPP BASE HIT · '+game.enemyBase.hp+' HP LEFT':'OPP BASE DOWN · HOLD THE LAST WAVE',1900);}
      if(squad.hp<=0)squad.done=true;
    }
    game.squads=game.squads.filter(s=>!s.done);
  }
  function missilePosition(m){
    const t=clamp(m.t,0,1);return{x:m.x0+(m.x1-m.x0)*t+Math.sin(t*Math.PI)*m.curve,y:m.y0+(m.y1-m.y0)*t};
  }
  function updateMissiles(dt){
    if(game.spawns<5+game.wave*2){game.spawnClock-=dt;if(game.spawnClock<=0){addMissile();game.spawns++;game.spawnClock=clamp(1.5-game.wave*.11,.72,1.5);}}
    for(const m of game.missiles){
      m.t+=dt*m.speed;const p=missilePosition(m);m.trail.push(p);if(m.trail.length>15)m.trail.shift();
      if(m.t>=1){m.dead=true;game.health--;game.fx.push({x:p.x,y:p.y,r:24,life:.9,color:'#ffb366'});playSound('city_hit');if(game.health<=0){endGame(false);return;}}
    }
    game.missiles=game.missiles.filter(m=>!m.dead);
    for(const shot of game.interceptors){
      const d=Math.hypot(shot.tx-shot.x,shot.ty-shot.y),step=620*dt;
      if(d<=step){shot.x=shot.tx;shot.y=shot.ty;shot.done=true;game.fx.push({x:shot.x,y:shot.y,r:12,life:.6,color:'#6cecff',blast:true});playSound('intercept');
        for(const m of game.missiles){if(length(missilePosition(m),shot)<82){m.dead=true;game.kills++;game.bomb=clamp(game.bomb+15,0,100);}}
      }else{shot.x+=(shot.tx-shot.x)/d*step;shot.y+=(shot.ty-shot.y)/d*step;}
    }
    game.interceptors=game.interceptors.filter(s=>!s.done);game.missiles=game.missiles.filter(m=>!m.dead);
    if(game.spawns>=5+game.wave*2&&game.missiles.length===0){game.waveClock+=dt;if(game.waveClock>1.8)nextWave();}else game.waveClock=0;
  }
  function update(dt){
    if(mode==='towers'||mode==='missiles'){
      if(!paused&&room?.role!=='guest'){
        if(!isVs()||roadPath.length>1){game.elapsed+=dt;if(isVs()){vs.budget=clamp(vs.budget+dt*3,0,300);vs.spawnCooldown=Math.max(0,(vs.spawnCooldown||0)-dt);}}
        game.bomb=clamp(game.bomb+dt*.65,0,100);
        if(mode==='towers'&&roadPath.length>1)updateTowers(dt);
        if(mode==='missiles')updateMissiles(dt);
        if(isVs()&&mode==='towers'&&game.elapsed>=90)finishVsRound();
        for(const fx of game.fx){fx.life-=dt;fx.r+=dt*(fx.blast?160:70);}
        game.fx=game.fx.filter(f=>f.life>0);
        roomTimer+=dt;if(room?.role==='host'&&roomTimer>.25){roomTimer=0;sendState();}
      }
      updateHud();
    }
    if(lastNotice&&performance.now()>lastNotice){noticeEl.classList.remove('show');lastNotice=0;}
  }
  function updateHud(){
    setText('hud-wave',isVs()?Math.max(0,Math.ceil(90-game.elapsed))+' SEC':mode==='menu'?'—':game.wave+' / '+game.maxWaves);
    setText('hud-health',String(Math.max(0,game.health))+' HP');
    $('enemy-base-stat').hidden=mode!=='towers'||isVs();
    setText('hud-enemy-base',Math.ceil(game.enemyBase.hp)+' HP');
    setText('hud-cash',isAttacker(room?.role)?'$'+Math.floor(vs.budget):mode==='missiles'?'∞': '$'+game.cash);
    setText('bomb-meter',Math.floor(game.bomb)+'%');
    const attacking=mode==='towers'&&isAttacker(room?.role),defending=mode==='towers'&&isDefender(room?.role);
    $('spawn-opp').hidden=!attacking;$('spawn-tank').hidden=!attacking;
    $('spawn-opp').disabled=!attacking||vs.budget<25||vs.spawnCooldown>0;$('spawn-tank').disabled=!attacking||vs.budget<75||vs.spawnCooldown>0;
    for(const [kind,id] of [['guard','tower-btn'],['sniper','sniper-btn'],['pulse','pulse-btn']]){
      const count=game.towers.filter(t=>(t.kind||'guard')===kind).length,config=TOWERS[kind],button=$(id);
      button.hidden=mode!=='towers'||attacking;
      button.disabled=mode!=='towers'||attacking||game.cash<config.cost||count>=config.cap;
      button.classList.toggle('selected',!bombSelected&&!barricadeSelected&&selectedTowerType===kind&&mode==='towers'&&!attacking);
      if(button.firstChild?.nodeType===3)button.firstChild.textContent=config.name+' · '+({guard:'FAST',sniper:'FAR',pulse:'GROUPS'}[kind])+' · $'+config.cost+' ';
      setText(kind+'-cap',count+'/'+config.cap);
    }
    $('barricade-btn').hidden=mode!=='towers'||isVs();$('squad-btn').hidden=mode!=='towers'||isVs();
    $('barricade-btn').disabled=mode!=='towers'||game.cash<60||game.barricades.length>=2||roadPath.length<2;
    $('barricade-btn').classList.toggle('selected',barricadeSelected&&mode==='towers');
    setText('barricade-cap',game.barricades.length+'/2');
    $('squad-btn').disabled=mode!=='towers'||game.cash<70||game.squads.length>=5||roadPath.length<2||game.enemyBase.hp<=0;
    if(mode==='towers'&&!isVs())setText('controls-hint',game.siege?'FINAL PUSH · SEND SQUADS TO THE OPP BASE':'HOLD HQ · BARRICADE TO REROUTE · SEND SQUADS TO RAID');
    setText('spawn-opp','SEND '+(kp.names.opp||'OPP').toUpperCase().slice(0,16)+' · $25');
    setText('spawn-tank','SEND '+(kp.names.tank||'TANK').toUpperCase().slice(0,16)+' · $75');
    $('bomb-btn').hidden=attacking;
    $('bomb-btn').disabled=game.bomb<100||!['towers','missiles'].includes(mode);
    $('bomb-btn').classList.toggle('selected',bombSelected);
    if(isVs()&&mode==='towers'){
      setText('hud-mode',attacking?'ATTACK':'DEFEND');
      setText('controls-hint',attacking?'SEND OPPS OR TANKS · BREAK THEIR HQ':'CLICK MAP TO BUILD · UPGRADE TOWERS · B FOR BOMB');
    }
  }
  function sprite(img,x,y,w,h,alpha=1){
    if(!img?.complete||!img.naturalWidth)return false;
    ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(img,x-w/2,y-h/2,w,h);ctx.restore();return true;
  }
  function glowLine(points,color,width){
    if(points.length<2)return;ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const [w,a] of [[width*3,.16],[width*1.8,.32],[width,.9]]){
      ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
      ctx.strokeStyle=color;ctx.globalAlpha=a;ctx.lineWidth=w;ctx.stroke();
    }ctx.restore();
  }
  function drawTowers(){
    drawMap();
    if(roads.length){ctx.save();ctx.strokeStyle='#75dbeb5c';ctx.lineWidth=1;for(const road of roads){if(road.length<2)continue;ctx.beginPath();ctx.moveTo(road[0].x,road[0].y);for(let i=1;i<road.length;i++)ctx.lineTo(road[i].x,road[i].y);ctx.stroke();}ctx.restore();}
    if(roadPath.length){glowLine(roadPath,'#ff438f',5);const spawn=roadPath[0],base=roadPath[roadPath.length-1];
      if(!isVs()){
        ctx.save();ctx.shadowColor='#ff547f';ctx.shadowBlur=20;ctx.fillStyle='#431021';ctx.beginPath();ctx.arc(spawn.x,spawn.y,29,0,Math.PI*2);ctx.fill();ctx.restore();
        sprite(assets.building2,spawn.x,spawn.y-9,70,72);
        const bx=clamp(spawn.x-35,8,W-130),by=clamp(spawn.y-58,12,H-70);ctx.fillStyle='#170710e8';ctx.fillRect(bx,by,122,30);ctx.fillStyle='#ff8ba8';ctx.font='bold 11px Arial';ctx.fillText('OPP BASE',bx+5,by+11);ctx.fillStyle='#713445';ctx.fillRect(bx+5,by+17,111,6);ctx.fillStyle='#ff5b7f';ctx.fillRect(bx+5,by+17,111*clamp(game.enemyBase.hp/game.enemyBase.maxHp,0,1),6);
      }else{ctx.fillStyle='#100516d9';ctx.fillRect(spawn.x-12,spawn.y-42,126,22);ctx.fillStyle='#ff8ab9';ctx.font='bold 13px Arial';ctx.fillText((kp.names.opp||'OPPS').toUpperCase().slice(0,15)+' IN',spawn.x,spawn.y-26);}
      ctx.save();ctx.shadowColor='#ffe182';ctx.shadowBlur=20;ctx.fillStyle='#ffd782';ctx.beginPath();ctx.arc(base.x,base.y,22,0,Math.PI*2);ctx.fill();ctx.restore();sprite(assets.building1,base.x,base.y-12,56,70);ctx.fillStyle='#fff0b8';ctx.font='bold 11px Arial';ctx.fillText('YOUR HQ',clamp(base.x-28,2,W-65),base.y+32);
    }
    for(const barrier of game.barricades){ctx.save();ctx.shadowColor='#ffb451';ctx.shadowBlur=18;sprite(assets.barricade,barrier.x,barrier.y,70,48);ctx.restore();}
    if(upgradeTarget&&mode==='towers'){
      const picked=game.towers.find(t=>length(t,upgradeTarget)<3);
      if(picked){const stats=towerStats(picked);ctx.save();ctx.fillStyle='#ff6aa91a';ctx.strokeStyle=stats.color+'aa';ctx.lineWidth=2;ctx.beginPath();ctx.arc(picked.x,picked.y,stats.range,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();}
    }
    for(const tower of game.towers){
      const stats=towerStats(tower),w=tower.kind==='sniper'?48:54,h=tower.kind==='sniper'?68:54;
      ctx.save();ctx.shadowColor=stats.color;ctx.shadowBlur=16;ctx.fillStyle='#171422';ctx.beginPath();ctx.arc(tower.x,tower.y,27,0,Math.PI*2);ctx.fill();ctx.restore();
      sprite(assets[stats.sprite],tower.x,tower.y,w,h);
      ctx.strokeStyle=stats.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(tower.x,tower.y,27,0,Math.PI*2);ctx.stroke();
      if(tower.level>1){ctx.fillStyle='#fff1ba';ctx.font='bold 11px Arial';ctx.fillText(({power:'P',reach:'R',rapid:'F'}[tower.path]||'U')+tower.level,tower.x-9,tower.y+39);}
    }
    for(const enemy of game.enemies){
      ctx.save();ctx.shadowColor='#ff4b6f';ctx.shadowBlur=12;
      if(enemy.kind==='runner')ctx.filter='hue-rotate(70deg) saturate(1.6)';if(enemy.kind==='armored')ctx.filter='sepia(1) saturate(2)';
      const size=enemy.kind==='runner'?29:enemy.tank?51:34;
      if(!sprite(enemy.tank?assets.tank:assets.opp,enemy.x,enemy.y,size,size)){ctx.fillStyle='#ff4b77';ctx.beginPath();ctx.arc(enemy.x,enemy.y,enemy.tank?17:12,0,Math.PI*2);ctx.fill();}
      ctx.restore();ctx.fillStyle='#1a0d16';ctx.fillRect(enemy.x-19,enemy.y-26,38,5);ctx.fillStyle=enemy.kind==='armored'?'#ffc56b':enemy.kind==='runner'?'#93f5ef':'#ff527b';ctx.fillRect(enemy.x-19,enemy.y-26,38*clamp(enemy.hp/enemy.maxHp,0,1),5);
      if(enemy.kind&&enemy.kind!=='opp'){ctx.fillStyle='#fff0f7';ctx.font='bold 9px Arial';ctx.fillText(enemy.kind.toUpperCase(),enemy.x-20,enemy.y-30);}
    }
    for(const squad of game.squads){ctx.save();ctx.shadowColor='#66e8ce';ctx.shadowBlur=16;ctx.filter='hue-rotate(155deg) saturate(1.6)';sprite(assets.opp,squad.x,squad.y,36,36);ctx.restore();ctx.strokeStyle='#75ffe0';ctx.lineWidth=2;ctx.beginPath();ctx.arc(squad.x,squad.y,21,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#d8fff2';ctx.font='bold 9px Arial';ctx.fillText('SQUAD',squad.x-17,squad.y-25);}
    for(const shot of game.shots){const color=TOWERS[shot.kind]?.color||'#ffeb9a';ctx.save();ctx.shadowColor=color;ctx.shadowBlur=16;ctx.fillStyle=color;ctx.beginPath();ctx.arc(shot.x,shot.y,shot.kind==='sniper'?4:6,0,Math.PI*2);ctx.fill();ctx.restore();}
    drawFx();
    if(!roadReal){ctx.fillStyle='#ffe7f2ba';ctx.font='11px Arial';ctx.fillText('TRAINING ROUTE · MAP TILES ARE REAL',13,H-13);}
  }
  function drawSkyline(){
    const img=assets.city;
    ctx.fillStyle='#190b25';ctx.fillRect(0,0,W,H);
    if(img.complete&&img.naturalWidth){const scale=Math.max(W/img.width,H/img.height),iw=img.width*scale,ih=img.height*scale;ctx.drawImage(img,(W-iw)/2,(H-ih)/2,iw,ih);}
    const tint=style===0?'#10061799':style===1?'#111b2499':'#190607a8';ctx.fillStyle=tint;ctx.fillRect(0,0,W,H);
    const ground=ctx.createLinearGradient(0,H*.48,0,H);ground.addColorStop(0,'#09081700');ground.addColorStop(1,'#06050eef');ctx.fillStyle=ground;ctx.fillRect(0,H*.45,W,H*.55);
    const accent=style===0?'#ff4d9a':style===1?'#64dbff':'#ffae75';
    ctx.save();ctx.strokeStyle=accent+'55';ctx.lineWidth=1;
    for(let i=-10;i<=10;i++){ctx.beginPath();ctx.moveTo(W/2,H*.44);ctx.lineTo(W/2+i*115,H);ctx.stroke();}
    for(let y=H*.54;y<H;y+=(y-H*.43)*.22+13){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    ctx.restore();
    for(let i=0;i<9;i++){
      const x=i*148-15,h=randSeed(i+14)*110+80;
      ctx.fillStyle=style===1?'#162a3d':'#180d21';ctx.fillRect(x,H-78-h,105,h);
      ctx.fillStyle=accent+'88';ctx.fillRect(x+8,H-78-h+10,5,h-18);
      ctx.fillStyle='#ffb7d455';for(let j=0;j<5;j++)ctx.fillRect(x+28+j*12,H-65-h,5,h*.6);
      if(i%2===0)sprite(i%3===0?assets.building1:assets.building2,x+52,H-108-h*.45,102,h*.75,.33);
    }
    ctx.fillStyle='#08070f';ctx.fillRect(0,H-75,W,75);ctx.fillStyle=accent;ctx.fillRect(0,H-78,W,3);
    for(const x of [180,600,1020]){
      ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=20;ctx.fillStyle='#23112d';ctx.fillRect(x-25,H-118,50,45);ctx.fillStyle=accent;ctx.fillRect(x-17,H-121,34,8);ctx.restore();
    }
    for(const m of game.missiles){
      if(m.trail.length>1)glowLine(m.trail,'#ff886a',2);
      const p=missilePosition(m);ctx.save();ctx.shadowColor='#ff9e73';ctx.shadowBlur=23;ctx.fillStyle='#fff0ad';ctx.beginPath();ctx.arc(p.x,p.y,6,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    for(const shot of game.interceptors){glowLine([{x:shot.bx,y:H-122},{x:shot.x,y:shot.y}],'#62eaff',3);ctx.fillStyle='#d1faff';ctx.beginPath();ctx.arc(shot.x,shot.y,5,0,Math.PI*2);ctx.fill();}
    drawFx();
    ctx.fillStyle='#ffe6f0';ctx.font='bold 13px Arial';ctx.fillText(style===0?'NEON SKYLINE':style===1?'ROOFTOP PERSPECTIVE':'CINEMATIC RADAR',18,29);
    ctx.fillStyle='#ffafc8';ctx.font='11px Arial';ctx.fillText('CLICK THE SKY TO INTERCEPT · THREE AUTO-SELECT BATTERIES',18,47);
  }
  function randSeed(n){const x=Math.sin(n*12.9898)*43758.5453;return x-Math.floor(x);}
  function drawFx(){for(const fx of game.fx){ctx.save();ctx.globalAlpha=clamp(fx.life/.7,0,1);ctx.strokeStyle=fx.color;ctx.shadowColor=fx.color;ctx.shadowBlur=23;ctx.lineWidth=fx.blast?6:3;ctx.beginPath();ctx.arc(fx.x,fx.y,fx.r,0,Math.PI*2);ctx.stroke();ctx.restore();}}
  function draw(){
    ctx.clearRect(0,0,W,H);
    if(mode==='towers'||(mode==='result'&&!stage.classList.contains('missile')))drawTowers();
    else if(mode==='missiles'||(mode==='result'&&stage.classList.contains('missile')))drawSkyline();
    else drawSkyline();
    if(paused){ctx.fillStyle='#04040ba6';ctx.fillRect(0,0,W,H);}
  }
  function loop(time){const dt=clamp((time-lastTime)/1000||0,0,.05);lastTime=time;update(dt);draw();raf=requestAnimationFrame(loop);}
  function bombAt(x,y){
    if(game.bomb<100)return;
    game.bomb=0;bombSelected=false;
    game.fx.push({x,y,r:18,life:.95,color:'#ffb45e',blast:true});playSound('city_hit');
    if(mode==='towers'){
      for(const enemy of game.enemies)if(length(enemy,{x,y})<155)hitEnemy(enemy,240,'bomb');
    }else if(mode==='missiles'){
      for(const m of game.missiles)if(length(missilePosition(m),{x,y})<190){m.dead=true;game.kills++;}
    }
    game.enemies=game.enemies.filter(e=>!e.dead);game.missiles=game.missiles.filter(m=>!m.dead);
    announce('BOMB RUN · OPPS PUSH ERASED',1300);
  }
  function closeTowerPanel(){upgradeTarget=null;$('tower-panel').hidden=true;}
  function upgradeCost(tower){return TOWERS[tower.kind||'guard'].upgrade+(tower.level===2?25:0);}
  function showTowerPanel(tower){
    upgradeTarget={x:tower.x,y:tower.y};$('tower-panel').hidden=false;
    const stats=towerStats(tower),path=tower.path||'PICK A PATH',cost=upgradeCost(tower);
    setText('tower-panel-title',stats.name+' · LEVEL '+tower.level+' / 3');
    setText('tower-panel-copy',stats.info+'  Range '+stats.range+'. '+(tower.level>=3?'Fully upgraded.':path==='PICK A PATH'?'POWER hits harder. REACH shoots farther. RAPID fires faster.':'Path: '+path.toUpperCase()+'.'));
    for(const [choice,id,label] of [['power','upgrade-power','POWER · HITS HARDER'],['reach','upgrade-reach','REACH · SHOOTS FARTHER'],['rapid','upgrade-rapid','RAPID · FIRES FASTER']]){
      const button=$(id);button.hidden=tower.level>=3||Boolean(tower.path&&tower.path!==choice);
      button.disabled=game.cash<cost;setText(id,label+' · $'+cost);
    }
  }
  function upgradeTower(tower,path){
    if(!tower||tower.level>=3||tower.path&&tower.path!==path)return;
    const cost=upgradeCost(tower);if(game.cash<cost){announce('NEED $'+cost+' TO UPGRADE',1100);return;}
    game.cash-=cost;tower.path=path;tower.level++;
    game.fx.push({x:tower.x,y:tower.y,r:8,life:.45,color:TOWERS[tower.kind||'guard'].color});
    playSound('build');announce(TOWERS[tower.kind||'guard'].name+' '+path.toUpperCase()+' LEVEL '+tower.level,1500);
    if(upgradeTarget&&length(tower,upgradeTarget)<3)showTowerPanel(tower);
    updateHud();
  }
  function handleAction(action,x,y,sourceRole=room?.role){
    if(!['towers','missiles'].includes(mode)||paused)return;
    if(isVs()){
      if(action==='spawn_opp'||action==='spawn_tank'){
        if(!isAttacker(sourceRole)||roadPath.length<2)return;
        const price=action==='spawn_tank'?75:25;
        if(vs.budget<price||vs.spawnCooldown>0)return;
        vs.budget-=price;vs.spawnCooldown=.75;addEnemy(action==='spawn_tank');game.spawns++;playSound('alarm');return;
      }
      if(!isDefender(sourceRole))return;
    }
    if(action==='bomb'){bombAt(x,y);return;}
    if(mode==='towers'){
      if(action==='send_squad'){sendSquad();return;}
      if(action==='barricade'){buildBarricade(x,y);return;}
      const existing=game.towers.find(t=>length(t,{x,y})<31);
      if(action==='upgrade_power'||action==='upgrade_reach'||action==='upgrade_rapid'){upgradeTower(existing,action.slice(8));return;}
      const kind=action==='tower'?'guard':action.startsWith('build_')?action.slice(6):'';
      if(!TOWERS[kind]||existing)return;
      const config=TOWERS[kind],count=game.towers.filter(t=>(t.kind||'guard')===kind).length;
      if(roadPath.length<2){announce('WAIT FOR THE STREET ROUTE',1200);return;}
      if(count>=config.cap){announce(config.name+' LIMIT: '+config.cap,1200);return;}
      if(game.cash<config.cost){announce('NEED $'+config.cost+' FOR '+config.name,1000);return;}
      if(roadPath.some(p=>length(p,{x,y})<23)){announce('PLACE IT BESIDE THE PINK ROAD',1100);return;}
      if(!roadPath.some(p=>length(p,{x,y})<190)){announce('BUILD CLOSER TO THE PINK ROAD',1100);return;}
      if(game.towers.some(t=>length(t,{x,y})<50)){announce('SPACE TOWERS APART',1000);return;}
      game.towers.push({x,y,kind,level:1,path:null,cool:0});game.cash-=config.cost;
      game.fx.push({x,y,r:7,life:.4,color:config.color});playSound('build');updateHud();
    }else if(action==='intercept'){
      const bx=[180,600,1020].sort((a,b)=>Math.abs(a-x)-Math.abs(b-x))[0];
      game.interceptors.push({x:bx,y:H-125,bx,tx:x,ty:y,done:false});playSound('launch');
    }
  }
  function pointerCoords(event){const r=canvas.getBoundingClientRect();return{x:(event.clientX-r.left)/r.width*W,y:(event.clientY-r.top)/r.height*H};}
  let sendingState=false,polling=false,commandQueue=Promise.resolve();
  async function roomRequest(path,method='GET',body,token=room?.token){
    const r=await fetch(API+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Room-Token':token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
    const value=await r.json();if(!r.ok)throw new Error(value.error||'Room unavailable');return value;
  }
  function snapshot(){return {mode,view:stage.classList.contains('missile')?'missiles':'towers',city,roadPath,roadReal,game,chapter:campaign.chapter,style,vs,resultState,roomKind:room?.kind||'coop',stamp:Date.now()};}
  async function sendState(){
    if(sendingState||room?.role!=='host')return;sendingState=true;
    try{await roomRequest('/room/'+room.code+'/state','PUT',snapshot());}catch(e){setText('room-status',e.message);}
    finally{sendingState=false;}
  }
  function applySnapshot(s){
    if(!s||!['towers','missiles','result','menu'].includes(s.mode))return;
    const oldWave=game.wave,oldHealth=game.health,oldMode=mode;
    const changedCity=s.city&&(s.city.lat!==city.lat||s.city.lon!==city.lon);
    mode=s.mode;city=s.city||city;roadPath=s.roadPath||[];roadReal=!!s.roadReal;game=s.game||game;style=s.style||0;vs=s.vs||null;resultState=s.resultState||null;campaign.chapter=s.chapter||campaign.chapter;
    if(room)room.kind=s.roomKind||room.kind;
    stage.classList.toggle('missile',s.view==='missiles');
    if(oldMode!==mode&&['towers','missiles'].includes(mode)){menu.hidden=true;$('coop-layer').hidden=true;resultLayer.hidden=true;startMusic();}
    if(mode==='menu'){menu.hidden=false;resultLayer.hidden=true;}
    if(mode==='result'){
      menu.hidden=true;resultLayer.hidden=false;
      if(isVs())showResult();
      else{setText('result-title',game.health>0?'HOOD SECURED':'RUN IT BACK');setText('result-copy','Host controls the next mission.');$('next-btn').hidden=true;$('retry-btn').hidden=true;}
    }
    if(game.wave>oldWave)playSound('alarm');if(game.health<oldHealth)playSound('city_hit');
    setText('hud-mode',mode==='towers'?'STREETS':mode==='missiles'?'SKYLINE':'READY');
    setText('run-label',isVs()?'VS · ROUND '+vs.round+' / 2 · '+room.code:'CO-OP '+room.code+' · CHAPTER '+(s.chapter||1));
    if(changedCity)tiles.clear();
    if(upgradeTarget&&mode==='towers'){
      const picked=game.towers.find(t=>length(t,upgradeTarget)<3);
      if(picked)showTowerPanel(picked);else closeTowerPanel();
    }
    updateHud();
  }
  function sendCommand(type,x,y){
    if(room?.role!=='guest')return;
    remoteCommands.push({seq:++commandSeq,type,x,y});remoteCommands=remoteCommands.slice(-50);
    const payload={seq:commandSeq,commands:remoteCommands};
    commandQueue=commandQueue.then(()=>roomRequest('/room/'+room.code+'/commands','PUT',payload)).catch(()=>announce('ROOM CONNECTION LOST',2000));
  }
  async function pollRoom(){
    if(!room||polling)return;polling=true;
    try{
      if(room.role==='host'){
        const data=await roomRequest('/room/'+room.code+'/commands');
        for(const command of data.commands||[])if(command.seq>remoteSeq){remoteSeq=command.seq;handleAction(command.type,command.x,command.y,'guest');}
      }else{const data=await roomRequest('/room/'+room.code+'/state');applySnapshot(data.state);}
    }catch(e){if(mode!=='menu')announce('CO-OP CONNECTION: '+e.message,1500);}
    finally{polling=false;}
  }
  function attachRoom(next){
    room=next;remoteSeq=0;commandSeq=0;remoteCommands=[];
    roomChoice=next.kind||'coop';
    setText('room-status',next.role==='host'?'ROOM '+next.code+' · share this code, then start.':'JOINED '+next.code+' · waiting for host.');
    setText('run-label',(next.kind==='vs'?'VS ':'CO-OP ')+next.code);
    $('start-towers').disabled=next.role==='guest'||next.kind==='vs';$('start-missiles').disabled=next.role==='guest'||next.kind==='vs';
    $('leave-room').hidden=false;
    updateRoomDialog();
    if(!window.hoodRoomInterval)window.hoodRoomInterval=setInterval(pollRoom,300);
  }
  function updateRoomDialog(){
    const versus=roomChoice==='vs';
    setText('room-kicker',versus?'2-PLAYER 1V1':'2-PLAYER CO-OP');
    setText('room-title',versus?'HOLD OR RAID THE HOOD':'HOLD IT TOGETHER');
    setText('room-copy',versus?'Share a room code. Host defends first, guest sends Opps and tanks. Then swap sides for round two.':'Share a room code. Both players defend the same city.');
    $('start-vs').hidden=!versus||room?.role!=='host'||room?.kind!=='vs';
  }
  function openRoom(kind){
    roomChoice=kind;updateRoomDialog();$('coop-layer').hidden=false;
    setText('room-status',room?.kind===kind?'ROOM '+room.code+' · '+room.role.toUpperCase():'Create a room or enter a code.');
  }
  async function createRoom(){
    try{setText('room-status','Creating room…');const data=await roomRequest('/room','POST',{kind:roomChoice},'');attachRoom({role:'host',kind:data.kind,code:data.code,token:data.token});await sendState();}
    catch(e){setText('room-status',e.message);}
  }
  async function joinRoom(){
    const code=$('room-code').value.trim().toUpperCase();
    if(!/^[A-Z0-9]{6}$/.test(code)){setText('room-status','Enter a six-character room code.');return;}
    try{setText('room-status','Joining room…');const data=await roomRequest('/room/'+code+'/join','POST',{},'');
      attachRoom({role:'guest',kind:data.kind,code,token:data.token});$('coop-layer').hidden=true;announce((data.kind==='vs'?'VS':'CO-OP')+' JOINED · WAIT FOR HOST',2500);pollRoom();
    }catch(e){setText('room-status',e.message);}
  }
  async function startVs(){
    if(room?.role!=='host'||room.kind!=='vs')return;
    try{const presence=await roomRequest('/room/'+room.code+'/presence');
      if(!presence.guestJoined){setText('room-status','Waiting for your opponent to join with code '+room.code+'.');return;}
      vs={round:1,attackerRole:'guest',budget:160,spawnCooldown:0,scores:{host:0,guest:0}};
      freshGame('towers','vs');sendState();
    }catch(e){setText('room-status',e.message);}
  }
  function leaveRoom(){
    room=null;vs=null;resultState=null;remoteCommands=[];
    if(window.hoodRoomInterval){clearInterval(window.hoodRoomInterval);window.hoodRoomInterval=null;}
    $('leave-room').hidden=true;$('start-vs').hidden=true;
    $('start-towers').disabled=false;$('start-missiles').disabled=false;
    $('coop-layer').hidden=true;goMenu();updateHud();
  }
  async function findCity(){
    const query=$('city-input').value.trim();
    if(query.length<2){setText('city-status','Enter a city or town.');return;}
    const cacheKey='hood-city-'+query.toLowerCase();
    try{const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');if(cached?.lat){setCity(cached);return;}}catch{}
    if(Date.now()-lastCitySearch<1200){setText('city-status','Wait a second before searching again.');return;}
    lastCitySearch=Date.now();
    $('find-city').disabled=true;setText('city-status','Finding '+query+'…');
    try{const url='https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q='+encodeURIComponent(query);
      const r=await fetch(url,{headers:{Accept:'application/json'}});if(!r.ok)throw new Error('City search unavailable');
      const data=await r.json();if(!data.length)throw new Error('No city found. Try city and state.');
      const item=data[0],label=[item.address?.city||item.address?.town||item.address?.village||query,item.address?.state||item.address?.country].filter(Boolean).join(', ');
      const selected={lat:Number(item.lat),lon:Number(item.lon),label};setCity(selected);
      try{localStorage.setItem(cacheKey,JSON.stringify(selected));}catch{}
    }catch(e){setText('city-status',e.message);}finally{$('find-city').disabled=false;}
  }
  function myCity(){
    if(!navigator.geolocation){setText('city-status','Location is unavailable in this browser.');return;}
    setText('city-status','Waiting for location permission…');
    navigator.geolocation.getCurrentPosition(p=>{const lat=Math.round(p.coords.latitude*1000)/1000,lon=Math.round(p.coords.longitude*1000)/1000;
      setCity({lat,lon,label:'Near you · '+lat.toFixed(3)+', '+lon.toFixed(3)});
    },e=>setText('city-status','Location unavailable: '+e.message),{enableHighAccuracy:false,maximumAge:300000,timeout:10000});
  }
  function goMenu(){
    mode='menu';paused=false;menu.hidden=false;pauseLayer.hidden=true;resultLayer.hidden=true;stage.classList.remove('missile');
    closeTowerPanel();
    vs=null;resultState=null;
    if(music)music.pause();setText('campaign-state','CAMPAIGN READY · '+chapterName());
    setText('run-label',room?(room.kind==='vs'?'VS ':'CO-OP ')+room.code:chapterName());setText('hud-mode','READY');setText('controls-hint','CHOOSE A MODE · MOUSE + KEYBOARD READY');
    if(room?.role==='host')sendState();
  }
  function nextChapter(){
    if(isVs()){if(room?.role==='host'&&vs.round===1){vs.round=2;vs.attackerRole='host';vs.budget=160;vs.spawnCooldown=0;freshGame('towers','vs');sendState();}return;}
    if(campaign.phase==='missiles')freshGame('missiles','campaign');else freshGame('towers','campaign');
  }
  function retry(){freshGame(stage.classList.contains('missile')?'missiles':'towers',game.stage);}
  canvas.addEventListener('pointerdown',event=>{
    if(!['towers','missiles'].includes(mode)||paused)return;const p=pointerCoords(event);
    if(isAttacker(room?.role))return;
    if(mode==='towers'&&!bombSelected&&!barricadeSelected){
      const existing=game.towers.find(t=>length(t,p)<31);
      if(existing){showTowerPanel(existing);return;}
    }
    closeTowerPanel();
    const action=bombSelected?'bomb':barricadeSelected?'barricade':mode==='towers'?'build_'+selectedTowerType:'intercept';
    if(bombSelected){bombSelected=false;buildSelected=true;}
    if(room?.role==='guest')sendCommand(action,p.x,p.y);else handleAction(action,p.x,p.y,room?.role);
  });
  $('start-towers').onclick=()=>{if(room?.role==='guest'||room?.kind==='vs')return;freshGame('towers','campaign');};
  $('start-missiles').onclick=()=>{if(room?.role==='guest'||room?.kind==='vs')return;freshGame('missiles','standalone');};
  $('find-city').onclick=findCity;$('city-input').onkeydown=e=>{if(e.key==='Enter')findCity();};$('my-city').onclick=myCity;
  function chooseTower(kind){selectedTowerType=kind;buildSelected=true;bombSelected=false;barricadeSelected=false;closeTowerPanel();announce(TOWERS[kind].name+' · '+TOWERS[kind].info,1800);updateHud();}
  $('tower-btn').onclick=()=>chooseTower('guard');$('sniper-btn').onclick=()=>chooseTower('sniper');$('pulse-btn').onclick=()=>chooseTower('pulse');
  $('barricade-btn').onclick=()=>{barricadeSelected=true;bombSelected=false;closeTowerPanel();announce('CLICK A PINK STREET TO FORCE A DETOUR · LIMIT 2',2200);updateHud();};
  $('squad-btn').onclick=()=>{if(room?.role==='guest')sendCommand('send_squad',0,0);else handleAction('send_squad',0,0,room?.role);};
  $('tower-panel-close').onclick=closeTowerPanel;
  for(const path of ['power','reach','rapid'])$('upgrade-'+path).onclick=()=>{
    if(!upgradeTarget)return;const point=upgradeTarget;
    if(room?.role==='guest')sendCommand('upgrade_'+path,point.x,point.y);
    else handleAction('upgrade_'+path,point.x,point.y,room?.role);
    closeTowerPanel();
  };
  $('bomb-btn').onclick=()=>{if(game.bomb>=100){closeTowerPanel();bombSelected=true;barricadeSelected=false;buildSelected=false;announce('CLICK THE OPPS TO DROP A BOMB',1700);updateHud();}};
  function sendSpawn(type){if(!isAttacker(room?.role)||mode!=='towers')return;if(room.role==='guest')sendCommand(type,0,0);else handleAction(type,0,0,'host');}
  $('spawn-opp').onclick=()=>sendSpawn('spawn_opp');$('spawn-tank').onclick=()=>sendSpawn('spawn_tank');
  $('pause-btn').onclick=()=>{if(!['towers','missiles'].includes(mode))return;paused=!paused;pauseLayer.hidden=!paused;};
  $('resume-btn').onclick=()=>{paused=false;pauseLayer.hidden=true;};
  $('menu-btn').onclick=goMenu;$('result-menu-btn').onclick=goMenu;$('next-btn').onclick=nextChapter;$('retry-btn').onclick=retry;
  $('sound-btn').onclick=()=>{muted=!muted;$('sound-btn').textContent=muted?'×':'♪';if(muted&&radioOpen)closeRadio();if(music){if(muted)music.pause();else startMusic();}};
  $('radio-btn').onclick=toggleRadio;$('radio-close').onclick=closeRadio;
  $('style-btn').onclick=()=>{style=(style+1)%3;$('style-btn').textContent='LOOK: '+['NEON','ROOFTOP','RADAR'][style];};
  $('map-btn').onclick=()=>{
    if(mapStyle==='streets'&&!hasImageryCoverage()){announce('USGS SATELLITE VIEW COVERS U.S. CITIES',2600);return;}
    mapStyle=mapStyle==='streets'?'satellite':'streets';try{localStorage.setItem('hood-map-style',mapStyle);}catch{}
    updateMapUI();announce(mapStyle==='satellite'?'USGS SATELLITE VIEW':'STREET MAP VIEW',1700);
  };
  $('fullscreen-btn').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();document.body.classList.remove('presenting');}else{await document.documentElement.requestFullscreen();document.body.classList.add('presenting');}}catch{announce('USE F11 FOR FULLSCREEN',1800);}};
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('presenting');});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(radioOpen){closeRadio();return;}if(document.body.classList.contains('presenting')){document.body.classList.remove('presenting');document.exitFullscreen?.().catch(()=>{});}else if(['towers','missiles'].includes(mode)){$('pause-btn').click();}return;}
    if(e.key.toLowerCase()==='b'&&game.bomb>=100){$('bomb-btn').click();}
    if(mode==='towers'&&e.key==='1')$('tower-btn').click();if(mode==='towers'&&e.key==='2')$('sniper-btn').click();if(mode==='towers'&&e.key==='3')$('pulse-btn').click();
    if(mode==='towers'&&e.key.toLowerCase()==='q')$('barricade-btn').click();if(mode==='towers'&&e.key.toLowerCase()==='s')$('squad-btn').click();
  });
  $('coop-open').onclick=()=>openRoom('coop');$('vs-open').onclick=()=>openRoom('vs');
  $('coop-close').onclick=()=>{$('coop-layer').hidden=true;};
  $('create-room').onclick=createRoom;$('join-room').onclick=joinRoom;$('start-vs').onclick=startVs;$('leave-room').onclick=leaveRoom;
  updateMapUI();loadKP();setInterval(loadKP,30000);goMenu();updateHud();raf=requestAnimationFrame(loop);
})();
