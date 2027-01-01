export function cardGridLayout(width,height=0) {
  const large=height>=420&&width>=400;
  const gap = large?8:5;
  const columns = Math.max(2,Math.floor((width + gap) / (large?122:72)));
  const tileWidth = (width - gap * (columns - 1)) / columns;
  const tileHeight = Math.round((tileWidth - 4) * 614 / 421) + 18;
  return { columns, gap, tileWidth, tileHeight, stride: tileHeight + gap };
}
