(() => {
  const API = '/_hatchet-kp';
  const DEFAULT_TITLE = "Hatchet's Hood Hero";
  const DEFAULT_SOUNDCLOUD = 'https://soundcloud.com/immortalhatchet';
  const SFX = ['launch','intercept','alarm','city_hit','click','build','damage','victory','defeat'];
  const DEFAULT_SFX = {launch:'missile_launch.ogg',intercept:'missile_intercept.ogg',alarm:'threat_alarm.ogg',city_hit:'city_impact.ogg',click:'click_001.ogg',build:'confirmation_001.ogg',damage:'explosionCrunch_000.ogg',victory:'forceField_000.ogg',defeat:'error_001.ogg'};
  const CHARACTERS={
    opp:{label:'THE OPP',role:'ENEMY / NORMAL',copy:'The quick, basic troublemaker. The first face players meet.',art:'opp.png'},
    tank:{label:'THE TANK',role:'ENEMY / HEAVY',copy:'Big health. Slow walk. Built to soak up tower fire.',art:'opp-tank.png'},
    guard:{label:'GUARD',role:'TOWER / FAST',copy:'Cheap, quick shots. Best at catching one Opp at a time.',art:'tower.png'},
    sniper:{label:'SNIPER',role:'TOWER / LONG RANGE',copy:'Slow heavy shots from far away. Great against tanks.',art:'tower-sniper.png'},
    pulse:{label:'PULSE',role:'TOWER / GROUP CONTROL',copy:'Hits a group and slows it down.',art:'tower-pulse.png'}
  };
  const IDEAS=[['Karen with Attitude','LOUD / FAST','K','#8c2756'],['Nerd with Drones','TECH / TRICKY','N','#275d76'],['Rock Tosser','CHEAP / QUICK','R','#735132'],['OG with a 9mm','TOUGH / STEADY','OG','#633c6e'],['Flamethrower Prepper','FIRE / HEAVY','P','#8b4826']];
  const DEFAULT_BRAND={theme:'neon',accent:'#ff3f90',background:'#140a19',tagline:'IMMORTAL MEANS FOREVER · YOUR CITY. YOUR CALL.'};
  const $ = id => document.getElementById(id);
  const game = window.kpGameState = {title:DEFAULT_TITLE,artRevision:'',artBase64:'',customMusic:false,musicWanted:false};
  const music = new Audio();
  music.loop = true;
  music.volume = 0.43;
  let config = {title:DEFAULT_TITLE,soundcloud:DEFAULT_SOUNDCLOUD,slots:{},names:{},revision:0}, pin = '', open = false, loaded = false;
  let selectedCharacter='opp',pendingSprite=null,pendingUrl='';
  const pendingBrandImages={art:null,skyline:null};
  const soundUrls = {};
  const status = message => { $('kp-status').textContent = message; $('kp-gate-status').textContent=message; };
  const asset = slot => slot?.url ? API + slot.url : '';
  const name = slot => config.slots?.[slot]?.name || 'Built-in';
  function previewUrl(slot) {
    return asset(config.slots?.[slot]) || (slot==='music' ? 'kp-preview/music_experiment_g.ogg' : 'kp-preview/'+DEFAULT_SFX[slot]);
  }
  async function api(path, options={}) {
    const headers = {...options.headers};
    if (pin && options.method && options.method!=='GET') headers['X-KP-Pin']=pin;
    const response = await fetch(API+path,{...options,headers,cache:'no-store'});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'KP request failed');
    return result;
  }
  function base64FromBlob(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1] || '');
      reader.onerror=reject;
      reader.readAsDataURL(blob);
    });
  }
  async function apply(next) {
    const oldArt = config.slots?.art?.url;
    const oldMusic = config.slots?.music?.url;
    config=next;
    game.title=next.title || DEFAULT_TITLE;
    document.title=game.title;
    $('kp-name').value=game.title;
    $('kp-sc-url').value=next.soundcloud || DEFAULT_SOUNDCLOUD;
    const art=asset(next.slots?.art);
    $('kp-current-art').src=art || 'hatchet-hood-backdrop.jpg';
    document.body.style.backgroundImage='linear-gradient(#08040ac9,#08040ac9),url("'+(art || 'hatchet-hood-backdrop.jpg')+'")';
    if (oldArt!==next.slots?.art?.url) {
      if (art) {
        try {
          const response=await fetch(art,{cache:'force-cache'});
          if (!response.ok) throw new Error('Art unavailable');
          game.artBase64=await base64FromBlob(await response.blob());
        } catch { game.artBase64=''; }
      } else game.artBase64='';
      game.artRevision=String(next.revision)+'-'+(art || 'default');
    }
    game.customMusic=Boolean(next.slots?.music);
    if (oldMusic!==next.slots?.music?.url) {
      const playing=!music.paused;
      music.pause();
      music.src=asset(next.slots?.music);
      if (playing && music.src) music.play().catch(()=>{});
    }
    for (const kind of SFX) soundUrls[kind]=asset(next.slots?.[kind]);
    render();
  }
  function render() {
    $('kp-art-name').textContent=name('art')==='Built-in'?'Built-in Hatchet city art':name('art');
    $('kp-music-name').textContent=name('music')==='Built-in'?'Built-in rotating game soundtrack':name('music');
    $('kp-music-preview').src=previewUrl('music');
    const holder=$('kp-sfx');
    holder.replaceChildren();
    for (const kind of SFX) {
      const row=document.createElement('div'); row.className='kp-row';
      const label=document.createElement('strong'); label.textContent=kind.replace('_',' ').toUpperCase(); row.append(label);
      const current=document.createElement('span'); current.className='kp-current'; current.textContent='Current: '+name(kind); row.append(current);
      const audio=document.createElement('audio'); audio.controls=true; audio.preload='none'; audio.src=previewUrl(kind); row.append(audio);
      const replace=document.createElement('button'); replace.type='button'; replace.textContent='REPLACE MP3'; replace.onclick=()=>choose(kind); row.append(replace);
      if (config.slots?.[kind]) { const restore=document.createElement('button');restore.type='button';restore.textContent='RESTORE BUILT-IN';restore.onclick=()=>reset(kind);row.append(restore); }
      holder.append(row);
    }
    $('kp-art-reset').hidden=!config.slots?.art;
    $('kp-music-reset').hidden=!config.slots?.music;
    const link=config.soundcloud||DEFAULT_SOUNDCLOUD;
    $('kp-sc-current').textContent='CURRENT LIVE: '+link;
    $('kp-sc-link').href=link;
    previewSoundcloud(link);
    renderCharacters();
    renderBrandLab();
  }
  function setupBrandLab(){
    const nav=document.createElement('button');nav.className='nav-item';nav.type='button';nav.dataset.panel='branding';nav.innerHTML='<span>03</span> BRAND LAB';
    const audioNav=document.querySelector('.nav-item[data-panel="audio"]');audioNav.before(nav);audioNav.innerHTML='<span>04</span> AUDIO & RADIO';
    const section=document.createElement('section');section.className='studio-panel';section.dataset.section='branding';section.hidden=true;
    section.innerHTML=`<div class="section-head"><div><p class="eyebrow">03 / BRAND LAB</p><h2>SET HIS LOOK<span class="spark">✳</span></h2><p>Choose a mood, tune the color, and write the line players see at the top. Preview first, then publish for everyone.</p></div></div>
      <div class="brand-layout"><div class="studio-box"><p class="eyebrow">ONE-CLICK LOOKS</p><div id="kp-brand-presets" class="brand-presets"><button type="button" data-theme="neon">NEON<br><small>Pink after dark</small></button><button type="button" data-theme="midnight">MIDNIGHT<br><small>Cold city blue</small></button><button type="button" data-theme="ember">EMBER<br><small>Fire and asphalt</small></button></div><label for="kp-brand-accent">ACCENT COLOR</label><div class="color-row"><input id="kp-brand-accent" type="color" value="#ff3f90"><span id="kp-brand-hex">#FF3F90</span></div><label for="kp-brand-tagline">SHORT TAGLINE</label><input id="kp-brand-tagline" type="text" maxlength="64" placeholder="Your city. Your call."><p class="helper">These controls change the game's title bar, menu highlights, buttons, and overall mood.</p><div class="character-actions"><button id="kp-brand-publish" type="button">PUBLISH THIS LOOK</button><button id="kp-brand-reset" type="button">RESTORE ORIGINAL</button></div></div>
      <div class="studio-box brand-preview-box"><div class="preview-heading"><span>LIVE PREVIEW</span><span>NOT PUBLISHED YET</span></div><div id="kp-brand-preview" class="brand-preview"><div class="brand-preview-top"><span>✳</span><small id="kp-brand-preview-tagline"></small></div><div class="brand-preview-body"><small>IMMORTAL HATCHET PRESENTS</small><strong id="kp-brand-preview-title">HATCHET'S<br>HOOD HERO</strong><span class="brand-preview-button">PLAY TOWER DEFENSE →</span></div></div></div></div>`;
    section.querySelector('.color-row').insertAdjacentHTML('afterend','<label for="kp-brand-background">BACKGROUND COLOR</label><div class="color-row"><input id="kp-brand-background" type="color" value="#140a19"><span id="kp-brand-background-hex">#140A19</span></div>');
    section.querySelector('.brand-layout').insertAdjacentHTML('afterend',`<div class="brand-images"><div class="studio-box"><p class="eyebrow">DROP ZONE 01 / MAIN SCREEN</p><h3>COVER IMAGE</h3><div id="kp-brand-art-drop" class="brand-image-drop" role="button" tabindex="0"><img id="kp-brand-art-preview" src="hatchet-hood-backdrop.jpg" alt="Preview of main screen image"><span>DROP JPG, PNG, OR WEBP HERE</span></div><small id="kp-brand-art-info">Current: built-in cover</small><div class="character-actions"><button id="kp-brand-art-pick" type="button">CHOOSE IMAGE</button><button id="kp-brand-art-publish" type="button" disabled>PUBLISH COVER</button><button id="kp-brand-art-reset" type="button" hidden>RESTORE</button></div></div><div class="studio-box"><p class="eyebrow">DROP ZONE 02 / BATTLE SCENE</p><h3>SKYLINE IMAGE</h3><div id="kp-brand-skyline-drop" class="brand-image-drop" role="button" tabindex="0"><img id="kp-brand-skyline-preview" src="hatchet-hood-backdrop.jpg" alt="Preview of skyline image"><span>DROP JPG, PNG, OR WEBP HERE</span></div><small id="kp-brand-skyline-info">Current: built-in skyline</small><div class="character-actions"><button id="kp-brand-skyline-pick" type="button">CHOOSE IMAGE</button><button id="kp-brand-skyline-publish" type="button" disabled>PUBLISH SKYLINE</button><button id="kp-brand-skyline-reset" type="button" hidden>RESTORE</button></div></div></div>`);
    document.querySelector('.studio-panel[data-section="audio"]').before(section);
    for(const button of section.querySelectorAll('[data-theme]'))button.onclick=()=>{section.dataset.theme=button.dataset.theme;const colors={neon:['#ff3f90','#140a19'],midnight:['#48c5ff','#081a2b'],ember:['#ff894d','#2b100c']}[button.dataset.theme];$('kp-brand-accent').value=colors[0];$('kp-brand-background').value=colors[1];previewBrandLab();};
    $('kp-brand-accent').oninput=previewBrandLab;$('kp-brand-background').oninput=previewBrandLab;$('kp-brand-tagline').oninput=previewBrandLab;
    $('kp-brand-publish').onclick=saveBrandLab;$('kp-brand-reset').onclick=resetBrandLab;
    for(const slot of ['art','skyline']){
      const drop=$('kp-brand-'+slot+'-drop');drop.onclick=()=>choose(slot);drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();drop.click();}};
      drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging');};drop.ondragleave=()=>drop.classList.remove('dragging');
      drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');previewBrandImage(e.dataTransfer.files[0],slot);};
      $('kp-brand-'+slot+'-pick').onclick=()=>choose(slot);
      $('kp-brand-'+slot+'-publish').onclick=()=>{if(pendingBrandImages[slot])upload(pendingBrandImages[slot].file,slot);};
      $('kp-brand-'+slot+'-reset').onclick=()=>reset(slot);
    }
  }
  function previewBrandLab(){
    const theme=document.querySelector('.studio-panel[data-section="branding"]').dataset.theme||'neon',accent=$('kp-brand-accent').value,background=$('kp-brand-background').value;
    $('kp-brand-hex').textContent=accent.toUpperCase();$('kp-brand-background-hex').textContent=background.toUpperCase();$('kp-brand-preview').dataset.theme=theme;$('kp-brand-preview').style.setProperty('--preview-accent',accent);$('kp-brand-preview').style.setProperty('--preview-background',background);
    const cover=pendingBrandImages.art?.url||asset(config.slots?.art)||'hatchet-hood-backdrop.jpg';
    $('kp-brand-preview').style.backgroundImage='linear-gradient(90deg,'+background+'f2,'+background+'99),url("'+cover+'")';
    $('kp-brand-preview-title').textContent=config.title||DEFAULT_TITLE;$('kp-brand-preview-tagline').textContent=$('kp-brand-tagline').value;
    for(const button of document.querySelectorAll('#kp-brand-presets button'))button.classList.toggle('selected',button.dataset.theme===theme);
  }
  function renderBrandLab(){
    const brand={...DEFAULT_BRAND,...config.branding};document.querySelector('.studio-panel[data-section="branding"]').dataset.theme=brand.theme;
    $('kp-brand-accent').value=brand.accent;$('kp-brand-background').value=brand.background;$('kp-brand-tagline').value=brand.tagline;
    for(const slot of ['art','skyline']){
      $('kp-brand-'+slot+'-preview').src=pendingBrandImages[slot]?.url||asset(config.slots?.[slot])||'hatchet-hood-backdrop.jpg';
      $('kp-brand-'+slot+'-info').textContent=pendingBrandImages[slot]?'Local preview · unpublished':'Current: '+(config.slots?.[slot]?.name||'built-in image');
      $('kp-brand-'+slot+'-publish').disabled=!pendingBrandImages[slot];$('kp-brand-'+slot+'-reset').hidden=!config.slots?.[slot];
    }
    previewBrandLab();
  }
  function previewBrandImage(file,slot){
    if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)){status('Drop a JPG, PNG, or WebP image.');return;}
    if(pendingBrandImages[slot]?.url)URL.revokeObjectURL(pendingBrandImages[slot].url);
    pendingBrandImages[slot]={file,url:URL.createObjectURL(file)};renderBrandLab();status('Previewing '+file.name+'. Press PUBLISH '+(slot==='art'?'COVER':'SKYLINE')+' when ready.');
  }
  function clearBrandImage(slot){if(pendingBrandImages[slot]?.url)URL.revokeObjectURL(pendingBrandImages[slot].url);pendingBrandImages[slot]=null;}
  async function saveBrandLab(){
    const branding={theme:document.querySelector('.studio-panel[data-section="branding"]').dataset.theme,accent:$('kp-brand-accent').value,background:$('kp-brand-background').value,tagline:$('kp-brand-tagline').value};
    try{const next=await api('/branding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(branding)});await apply(next);status('The new look is live for everyone.');}
    catch(e){status(e.message);}
  }
  async function resetBrandLab(){try{const next=await api('/branding',{method:'DELETE'});await apply(next);status('Original Hatchet look restored.');}catch(e){status(e.message);}}
  function characterArt(kind){return asset(config.slots?.['sprite_'+kind])||CHARACTERS[kind].art;}
  function clearPending(){if(pendingUrl)URL.revokeObjectURL(pendingUrl);pendingUrl='';pendingSprite=null;$('kp-sprite-replace').textContent='CHOOSE ART';}
  function renderCharacters(){
    const holder=$('kp-character-tabs');holder.replaceChildren();
    for(const [kind,character] of Object.entries(CHARACTERS)){
      const button=document.createElement('button');button.type='button';button.className=kind===selectedCharacter?'selected':'';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(kind===selectedCharacter));
      const image=document.createElement('img');image.src=characterArt(kind);image.alt='';
      const label=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=config.names?.[kind]||character.label;small.textContent=character.role.split('/')[0].trim();label.append(strong,small);button.append(image,label);
      button.onclick=()=>{clearPending();selectedCharacter=kind;renderCharacters();};holder.append(button);
    }
    const character=CHARACTERS[selectedCharacter];
    $('kp-role-label').textContent=character.role;$('kp-character-title').textContent=config.names?.[selectedCharacter]||character.label;$('kp-character-copy').textContent=character.copy;
    $('kp-character-name').value=config.names?.[selectedCharacter]||character.label;
    $('kp-sprite-preview').src=pendingUrl||characterArt(selectedCharacter);
    $('kp-sprite-current').textContent=config.slots?.['sprite_'+selectedCharacter]?.name||'Built-in '+character.label+' art';
    $('kp-preview-status').textContent=pendingSprite?'UNPUBLISHED PREVIEW':config.slots?.['sprite_'+selectedCharacter]?'CUSTOM ART LIVE':'BUILT-IN ART';
    $('kp-sprite-reset').hidden=!config.slots?.['sprite_'+selectedCharacter];$('kp-character-name-reset').hidden=!config.names?.[selectedCharacter];
    $('kp-ideas').querySelectorAll('button').forEach(button=>{button.disabled=!['opp','tank'].includes(selectedCharacter);});
  }
  function renderIdeas(){
    const holder=$('kp-ideas');holder.replaceChildren();
    for(const [name,role,glyph,color] of IDEAS){
      const button=document.createElement('button');button.type='button';button.className='idea-card';button.style.setProperty('--idea',color);
      const icon=document.createElement('span');icon.className='idea-glyph';icon.textContent=glyph;
      const small=document.createElement('small');small.textContent=role;
      const strong=document.createElement('strong');strong.textContent=name.toUpperCase();
      const hint=document.createElement('em');hint.textContent='TRY THIS NAME →';button.append(icon,small,strong,hint);
      button.onclick=()=>{if(!['opp','tank'].includes(selectedCharacter))return;$('kp-character-name').value=name;$('kp-character-name').focus();status('Name idea loaded. Press SAVE NAME to publish it.');};holder.append(button);
    }
  }
  function validSoundcloud(value){
    try{const url=new URL(String(value||'').trim());return url.protocol==='https:'&&url.hostname==='soundcloud.com'&&/^\/immortalhatchet(?:\/[a-z0-9-]+)?\/?$/i.test(url.pathname)?url.origin+url.pathname.replace(/\/$/,''):null;}
    catch{return null;}
  }
  async function previewSoundcloud(value){
    const url=validSoundcloud(value);
    if(!url){status('Use a link from soundcloud.com/immortalhatchet.');return;}
    let src='https://w.soundcloud.com/player/?url='+encodeURIComponent(url)+'&color=%23ff3f90&auto_play=false&show_comments=false';
    try{
      const response=await fetch('https://soundcloud.com/oembed?format=json&url='+encodeURIComponent(url),{cache:'force-cache'});
      if(response.ok){const data=await response.json();const parsed=new DOMParser().parseFromString(data.html||'','text/html');const candidate=parsed.querySelector('iframe')?.getAttribute('src');const player=new URL(candidate);
        if(player.protocol==='https:'&&player.hostname==='w.soundcloud.com'){player.searchParams.set('color','#ff3f90');player.searchParams.set('auto_play','false');src=player.href;}
      }
    }catch{}
    if(validSoundcloud($('kp-sc-url').value)===url)$('kp-sc-preview').src=src;
  }
  async function saveSoundcloud(){
    const url=validSoundcloud($('kp-sc-url').value);
    if(!url){status('Use your Immortal Hatchet profile or track link.');return;}
    try{const next=await api('/soundcloud',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});await apply(next);status('Hatchet Radio link is live for everyone.');}
    catch(e){status(e.message);}
  }
  async function resetSoundcloud(){
    try{const next=await api('/soundcloud',{method:'DELETE'});await apply(next);status('Hatchet Radio restored to the full profile.');}
    catch(e){status(e.message);}
  }
  window.kpPlaySfx = kind => {
    if (!soundUrls[kind]) return false;
    const sound=new Audio(soundUrls[kind]);
    sound.volume=kind==='alarm'?0.38:0.55;
    sound.playbackRate=0.94+Math.random()*0.12;
    sound.play().catch(()=>{});
    return true;
  };
  window.kpSetMusicWanted = wanted => {
    game.musicWanted=Boolean(wanted);
    if (!game.musicWanted) music.pause();
    else if (game.customMusic) music.play().catch(()=>{});
  };
  function show(openNow) {
    open=openNow; $('kp-screen').hidden=!open;
    $('kp-gate').hidden=Boolean(pin); $('kp-editor').hidden=!pin;
    if (open) { status(''); if (!pin) $('kp-pin').focus(); }
  }
  async function unlock() {
    const entered=$('kp-pin').value.trim();
    if (!entered) return;
    try { await fetch(API+'/auth',{method:'POST',headers:{'X-KP-Pin':entered}}).then(async r => {if (!r.ok) throw new Error((await r.json()).error || 'Wrong code');});
      pin=entered; $('kp-pin').value=''; show(true); status('KP unlocked. Changes go live for everyone.');
    } catch(e) { status(e.message); }
  }
  function choose(slot) {
    const input=$('kp-file'); input.value='';
    input.accept=slot.startsWith('sprite_')?'image/png,image/webp':slot==='art'||slot==='skyline'?'image/jpeg,image/png,image/webp':'.mp3,audio/mpeg';
    input.dataset.slot=slot; input.click();
  }
  async function convertArt(file) {
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement('canvas'); canvas.width=1280; canvas.height=720;
    const ctx=canvas.getContext('2d');
    const scale=Math.max(1280/bitmap.width,720/bitmap.height);
    const w=bitmap.width*scale,h=bitmap.height*scale;
    ctx.drawImage(bitmap,(1280-w)/2,(720-h)/2,w,h);bitmap.close();
    return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.83));
  }
  async function convertSprite(file){
    if(!['image/png','image/webp'].includes(file.type))throw new Error('Choose a PNG or WebP sprite.');
    const bitmap=await createImageBitmap(file);
    if(bitmap.width<128||bitmap.height<128){bitmap.close();throw new Error('Use an image at least 128 × 128 pixels.');}
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
    const context=canvas.getContext('2d');const scale=Math.min(456/bitmap.width,456/bitmap.height);
    const width=bitmap.width*scale,height=bitmap.height*scale;
    context.drawImage(bitmap,(512-width)/2,(512-height)/2,width,height);bitmap.close();
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }
  function previewSprite(file){
    if(!file)return;
    if(!['image/png','image/webp'].includes(file.type)){status('Choose a PNG or WebP sprite.');return;}
    clearPending();pendingSprite={file,kind:selectedCharacter};pendingUrl=URL.createObjectURL(file);
    $('kp-sprite-preview').src=pendingUrl;$('kp-preview-status').textContent='UNPUBLISHED PREVIEW';
    $('kp-sprite-replace').textContent='PUBLISH THIS ART';status('Previewing '+file.name+'. Press PUBLISH THIS ART to make it live.');
  }
  async function upload(file,slot) {
    if (!file) return;
    const imageSlot=slot==='art'||slot==='skyline'||slot.startsWith('sprite_');
    if (!imageSlot && !(/\.mp3$/i.test(file.name) && (file.type==='audio/mpeg'||file.type==='audio/mp3'||!file.type))) { status('Choose an MP3 file.'); return; }
    status('Uploading '+file.name+'…');
    try {
      const sprite=slot.startsWith('sprite_');
      const body=sprite?await convertSprite(file):slot==='art'||slot==='skyline'?await convertArt(file):file;
      const limit=sprite?1500000:slot==='art'||slot==='skyline'?2000000:slot==='music'?15000000:3000000;
      if (!body || body.size>limit) throw new Error('File is too large for this slot.');
      const next=await api('/slot/'+slot,{method:'PUT',body,headers:{'Content-Type':sprite?'image/png':slot==='art'||slot==='skyline'?'image/jpeg':'audio/mpeg','X-File-Name':file.name}});
      if(sprite)clearPending();if(slot==='art'||slot==='skyline')clearBrandImage(slot);
      await apply(next);status(file.name+' is live for everyone.');
    } catch(e) { status(e.message); }
  }
  async function reset(slot) {
    try { if(slot.startsWith('sprite_'))clearPending();if(slot==='art'||slot==='skyline')clearBrandImage(slot);const next=await api('/slot/'+slot,{method:'DELETE'}); await apply(next);status(slot+' restored for everyone.'); }
    catch(e) { status(e.message); }
  }
  async function saveTitle() {
    try { const next=await api('/title',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('kp-name').value})});
      await apply(next);status('Game name is live for everyone.');
    } catch(e) { status(e.message); }
  }
  async function saveCharacterName(){
    const kind=selectedCharacter,name=$('kp-character-name').value.trim();
    try{const next=await api('/names',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,name})});await apply(next);status(name+' is now live in the game.');}
    catch(e){status(e.message);}
  }
  async function resetCharacterName(){
    try{const next=await api('/names?kind='+encodeURIComponent(selectedCharacter),{method:'DELETE'});await apply(next);status('Built-in name restored.');}
    catch(e){status(e.message);}
  }
  async function refresh() {
    try { const next=await api('/config'); if (!loaded || next.revision!==config.revision) { await apply(next); loaded=true; } }
    catch { if (open) status('Shared KP storage is temporarily unavailable.'); }
  }
  $('kp-open').onclick=()=>show(true);
  $('kp-close').onclick=()=>{location.href=window.top===window.self?'https://www.spartaneo.com/hatchet':'index.html';};
  $('kp-unlock').onclick=unlock;
  $('kp-pin').onkeydown=e=>{if(e.key==='Enter')unlock();};
  $('kp-save-name').onclick=saveTitle;
  $('kp-save-character-name').onclick=saveCharacterName;
  $('kp-character-name-reset').onclick=resetCharacterName;
  $('kp-sprite-replace').onclick=()=>{if(pendingSprite&&pendingSprite.kind===selectedCharacter)upload(pendingSprite.file,'sprite_'+selectedCharacter);else choose('sprite_'+selectedCharacter);};
  $('kp-sprite-reset').onclick=()=>reset('sprite_'+selectedCharacter);
  const drop=$('kp-drop-zone');drop.onclick=()=>choose('sprite_'+selectedCharacter);
  drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();drop.click();}};
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging');};
  drop.ondragleave=()=>drop.classList.remove('dragging');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');previewSprite(e.dataTransfer.files[0]);};
  setupBrandLab();
  for(const button of document.querySelectorAll('.nav-item'))button.onclick=()=>{
    for(const item of document.querySelectorAll('.nav-item'))item.classList.toggle('active',item===button);
    for(const section of document.querySelectorAll('.studio-panel'))section.hidden=section.dataset.section!==button.dataset.panel;
  };
  $('kp-copy-prompt').onclick=async()=>{
    const kind=selectedCharacter,character=CHARACTERS[kind];
    const prompt='Create a top-down 2D game sprite for '+(config.names?.[kind]||character.label)+'. '+character.copy+' Neon pink and black street-defense game. Single full character or tower centered, strong readable silhouette, transparent background, no text, no border, square 512 x 512 PNG. Safe for a small on-screen icon.';
    try{await navigator.clipboard.writeText(prompt);status('AI art prompt copied. Paste it into your image tool.');}catch{status(prompt);}
  };
  $('kp-art-replace').onclick=()=>choose('art');
  $('kp-music-replace').onclick=()=>choose('music');
  $('kp-art-reset').onclick=()=>reset('art');
  $('kp-music-reset').onclick=()=>reset('music');
  $('kp-sc-pick').onchange=()=>{if($('kp-sc-pick').value){$('kp-sc-url').value=$('kp-sc-pick').value;previewSoundcloud($('kp-sc-url').value);}};
  $('kp-sc-preview-btn').onclick=()=>previewSoundcloud($('kp-sc-url').value);
  $('kp-sc-save').onclick=saveSoundcloud;$('kp-sc-reset').onclick=resetSoundcloud;
  $('kp-file').onchange=e=>{const file=e.target.files[0],slot=e.target.dataset.slot;if(slot.startsWith('sprite_'))previewSprite(file);else if(slot==='art'||slot==='skyline'){previewBrandImage(file,slot);document.querySelector('.nav-item[data-panel="branding"]').click();}else upload(file,slot);};
  $('kp-screen').onclick=e=>{if(e.target===$('kp-screen'))show(false);};
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && open && !pin)location.href='index.html';});
  document.addEventListener('pointerdown',()=>{if(game.customMusic && game.musicWanted && music.paused) music.play().catch(()=>{});},{passive:true});
  renderIdeas();renderCharacters();show(true);refresh(); setInterval(refresh,30000);
  setInterval(()=>{if (loaded && document.title!==game.title) document.title=game.title;},3000);
})();
