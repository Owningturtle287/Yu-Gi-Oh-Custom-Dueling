// Browse only cards the current player may inspect. Never include a draw
// pile, a private Extra Deck or a face-down opponent card in the controls.
const labels={hand:'hand',monsters:'monster zone',spells:'back row',field:'Field Zone',grave:'Graveyard',banished:'banished cards',extra:'Extra Deck'};
export function readerContext(match,uid,hidden){
  for(const [side,player] of match.players.entries())for(const [zone,label] of Object.entries(labels)){
    const row=zone==='field'?[player.field]:player[zone]||[];
    const slot=row.findIndex(card=>card?.uid===uid);
    if(slot<0)continue;
    const list=side&&zone==='extra'?[]:row.filter(c=>c&&!hidden(c.uid)).map(c=>c.uid);
    if(zone==='grave'||zone==='banished')list.reverse();
    const index=list.indexOf(uid);
    return {place:(side?'Opponent’s ':'Your ')+label+(['monsters','spells'].includes(zone)?' '+(slot+1):''),
      list:index<0?[]:list,index,zone,side};
  }
  return {place:'Card details',list:[],index:-1};
}
export function readerLayout(width,height,x){
  const dock=width>=980&&height>=560;
  const size=Math.round(Math.min(width*.445,Math.max(248,Math.min(dock?390:335,width*(dock ? .273 : .38)))));
  return {dock,size,right:!dock&&x<width/2};
}
export function positionReader(main,modal,uid,rotated){
  const session=main.querySelector('.duel-session');
  if(!session)return;
  const active=uid&&modal.open&&modal.querySelector('.duel-card-viewer');
  const previous=main.querySelector('[data-reading]');
  if(!active){
    previous?.removeAttribute('data-reading');
    if(session.style.paddingLeft)session.style.removeProperty('padding-left');
    return;
  }
  const anchor=[...main.querySelectorAll('[data-duel-card]')].find(el=>el.dataset.duelCard===uid&&!el.classList.contains('duel-quick-action'));
  if(previous!==anchor){previous?.removeAttribute('data-reading');anchor?.setAttribute('data-reading','true');}
  const rect=main.getBoundingClientRect(),a=anchor?.getBoundingClientRect();
  const w=main.clientWidth||(rotated?rect.height:rect.width),h=main.clientHeight||(rotated?rect.width:rect.height);
  if(!w||!h)return;
  const scale=(rotated?rect.height:rect.width)/w||1;
  const x=a?(rotated?a.top+a.height/2-rect.top:a.left+a.width/2-rect.left)/scale:w;
  const doc=main.ownerDocument;
  const css=doc.defaultView.getComputedStyle(doc.documentElement);
  const inset=edge=>Math.max(0,parseFloat(css.getPropertyValue('--duel-safe-'+edge))||0);
  const left=inset('left'),rightInset=inset('right'),top=inset('top'),bottom=inset('bottom');
  const {dock,size,right}=readerLayout(w-left-rightInset,h-top-bottom,x-left);
  const offset=right?w-rightInset-size/2-8:left+size/2+8;
  const middle=(top-bottom)/2;
  session.style.paddingLeft=dock?(size+left+16)+'px':'';
  modal.dataset.edge=right?'right':'left';
  modal.dataset.docked=String(dock);
  modal.style.setProperty('--reader-w',size+'px');
  modal.style.setProperty('--reader-h',Math.min(820,h-top-bottom-16)+'px');
  modal.style.setProperty('--reader-x',(rotated?(rect.left+rect.width/2)/scale-middle:rect.left/scale+offset)+'px');
  modal.style.setProperty('--reader-y',(rotated?rect.top/scale+offset:(rect.top+rect.height/2)/scale+middle)+'px');
}
