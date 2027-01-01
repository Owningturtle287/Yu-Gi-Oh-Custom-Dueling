// Engraved compass marks are vector geometry so they stay sharp at any
// board size. All decorative layers are inert and contain no game state.
const rays=Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30})">
  <path d="M-20 -215L0 -261L20 -215L0 -178Z M0 -259V-177 M-18 -215H18"/>
  <circle cy="-275" r="3" fill="currentColor"/>
  <path d="M-4 -286L0 -294L4 -286L0 -279Z M0 -172L-36 -134L0 -105L36 -134Z"/>
</g>`).join('');
export const compass=`<svg class="atlas-compass" viewBox="-304 -304 608 608" aria-hidden="true">
  <g stroke="currentColor" fill="none">
    <circle r="298"/><circle r="292" stroke-width="3"/>
    <circle r="274" stroke-width="11" stroke-dasharray="1 5"/>
    <circle r="263"/><circle r="253"/><circle r="217" stroke-width="2"/>
    <circle r="176"/><circle r="172"/><circle r="105"/><circle r="98" stroke-width="4" stroke-dasharray="1 4"/>
    ${rays}
    <path d="M0-215L186 108H-186Z M0 215L186-108H-186Z M0-215L215 0L0 215L-215 0Z"/>
    <path d="M0-125L21-21L125 0L21 21L0 125L-21 21L-125 0L-21-21Z"/>
  </g>
</svg>`;

const glyphs={
  monsters:'M12 2L21 6V12Q21 18 12 22Q3 18 3 12V6Z M12 6L15 12L12 17L9 12Z',
  spells:'M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z M4 3L6 5M20 3L18 5M4 21L6 19M20 21L18 19',
  field:'M2 19L9 5L13 13L17 8L22 19Z M5 4H7 M6 3V5',
  grave:'M5 20H19 M7 17V8A5 5 0 0 1 17 8V17Z M10 9H14M12 7V13',
  banished:'M12 2L22 12L12 22L2 12Z M4 20L20 4',
  deck:'M5 6H17V21H5Z M8 3H20V18',
  extra:'M12 2L22 12L12 22L2 12Z M8 12H16M12 8V16'
};
const titles={monsters:'Monster',spells:'Spell / Trap',grave:'Graveyard',banished:'Out',field:'Field',deck:'Deck',extra:'Extra'};
export function zoneMark(zone){
  return `<span class="duel-empty-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.35"><path d="${glyphs[zone]}"/></svg><small>${titles[zone]}</small></span>`;
}
