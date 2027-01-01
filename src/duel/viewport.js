export const isRotated=element=>element?.ownerDocument.documentElement.dataset.duelRotated==='true';
export function landscapeSize(window){return {width:Math.max(window.innerWidth,window.innerHeight),height:Math.min(window.innerWidth,window.innerHeight)};}
export function localRect(element,root){
  const r=element?.getBoundingClientRect(),base=root?.getBoundingClientRect();if(!r||!base)return null;
  if(isRotated(root))return {left:r.top-base.top,top:base.right-r.right,width:r.height,height:r.width};
  const html=root.ownerDocument.documentElement;
  const scale=html.dataset.display==='desktop'?Number(html.style.getPropertyValue('--desk-scale'))||1:1;
  return {left:(r.left-base.left)/scale,top:(r.top-base.top)/scale,width:r.width/scale,height:r.height/scale};
}
