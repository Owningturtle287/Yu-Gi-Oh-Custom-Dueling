// Keep the field's logical pixels independent of screen density. Resolution
// presets limit the canvas, never request a change to the OS display mode.
export const DISPLAY_KEY='duel-atlas.display.v1';
export const sizes={fit:'Fit window',720:'1280 × 720',900:'1600 × 900',1080:'1920 × 1080'};
export function displaySettings(input){
  return {
    mode:['desktop','mobile'].includes(input?.mode)?input.mode:'auto',
    size:Object.hasOwn(sizes,input?.size)?String(input.size):'fit',
    text:input?.text==='large'?'large':'standard',
    reduced:input?.reduced===true
  };
}
export function displayGeometry(prefs,width,height,fine){
  const desktop=prefs.mode==='desktop'||prefs.mode==='auto'&&fine&&width>=700&&height>=530;
  const rotated=!desktop&&height>width;
  const scale=desktop?Math.min(1,Math.max(width,1)/568,Math.max(height,1)/320):1;
  const cap=prefs.mode==='desktop'&&prefs.size!=='fit'?Number(prefs.size):Infinity;
  const w=Math.min((rotated?height:width)/scale,Math.round(cap*16/9));
  const h=Math.min((rotated?width:height)/scale,cap);
  return {desktop,rotated,w:Math.floor(w),h:Math.floor(h),scale};
}
export function installDisplay(win,doc,notify){
  const root=doc.documentElement;
  let prefs=displaySettings(null);
  try{prefs=displaySettings(JSON.parse(win.localStorage.getItem(DISPLAY_KEY)));}catch{}
  function apply(){
    const {desktop,rotated,w,h,scale}=displayGeometry(prefs,win.innerWidth,win.innerHeight,win.matchMedia('(pointer:fine)').matches);
    root.dataset.display=desktop?'desktop':'mobile';
    root.dataset.text=prefs.text;
    root.dataset.motion=prefs.reduced?'reduced':'system';
    root.style.setProperty('--desk-scale',String(scale));
    root.style.setProperty('--desk-width',w+'px');
    root.style.setProperty('--desk-height',h+'px');
    const label=doc.querySelector('#display-size');
    if(label)label.textContent=(desktop?'Desktop':rotated?'Landscape · rotated':'Landscape')+' · '+w+' × '+h;
    const full=doc.querySelector('[data-action="fullscreen"]');
    if(full)full.textContent=doc.fullscreenElement?'Exit full screen':'Full screen';
  }
  apply();
  win.addEventListener('resize',apply);
  doc.addEventListener('fullscreenchange',apply);
  function update(next){
    const previous=prefs;
    prefs=displaySettings(next);
    try{win.localStorage.setItem(DISPLAY_KEY,JSON.stringify(prefs));}
    catch{notify('Display preferences will last for this session.',true);}
    apply();
    win.dispatchEvent(new win.Event('resize'));
    if(previous.reduced!==prefs.reduced)doc.dispatchEvent(new win.Event('displaychange'));
  }
  return {
    apply,
    controls(){
      const options=(map,value)=>Object.entries(map).map(([key,label])=>'<option value="'+key+'" '+(value===key?'selected':'')+'>'+label+'</option>').join('');
      return `<section class="display-prefs">
        <div class="pref-section"><h3>Display</h3><output id="display-size"></output></div>
        <div class="display-grid">
          <label>Layout<select id="display-mode">${options({auto:'Automatic',desktop:'Desktop',mobile:'Mobile'},prefs.mode)}</select></label>
          <label>Resolution limit<select id="display-limit">${options({fit:sizes.fit},prefs.size)}${options(Object.fromEntries(Object.entries(sizes).filter(([k])=>k!=='fit')),prefs.size)}</select></label>
          <label>Reading size<select id="display-text">${options({standard:'Standard',large:'Larger'},prefs.text)}</select></label>
          <label class="motion-pref"><input id="display-reduced" type="checkbox" ${prefs.reduced?'checked':''}>Reduce effects</label>
        </div>
        <p id="display-help"></p>
        <div class="display-tools">${doc.documentElement.requestFullscreen&&doc.fullscreenEnabled!==false?'<button data-action="fullscreen">Full screen</button>':''}<button id="display-reset">Restore defaults</button></div>
      </section>`;
    },
    bind(){
      const get=id=>doc.getElementById('display-'+id);
      const sync=()=>{
        get('mode').value=prefs.mode;get('limit').value=prefs.size;
        get('text').value=prefs.text;get('reduced').checked=prefs.reduced;
        get('limit').disabled=prefs.mode!=='desktop';
        get('help').textContent={
          auto:'Choose Desktop for an upright window and resolution options.',
          desktop:'Stays upright as you resize. The canvas fits your window up to the selected limit.',
          mobile:'Keeps the board in landscape and rotates it on portrait screens.'
        }[prefs.mode];
        apply();
      };
      const change=()=>{
        update({mode:get('mode').value,size:get('limit').value,text:get('text').value,reduced:get('reduced').checked});
        sync();
      };
      for(const key of ['mode','limit','text','reduced'])get(key).onchange=change;
      get('reset').onclick=()=>{update(null);sync();};
      sync();
    },
    async fullscreen(){
      try{
        if(doc.fullscreenElement)await doc.exitFullscreen();
        else await root.requestFullscreen();
      }catch{notify('Full screen is unavailable in this browser.',true);}
      apply();
    }
  };
}
