/* Team portraits. One construction for everybody: the same head, eye line, neck and shoulders,
   light from the left. Only hair, clothes and colours differ.
   .pu holds the pupils and .fr the face, main.js nudges both towards the pointer. */
const FACES = (() => {
  const INK = '#0D2E30', HEAD = 'M97 126C97 86 119 64 150 64s53 22 53 62v18c0 36-24 64-53 64s-53-28-53-64z';
  const SHOULDERS = 'M34 302c3-41 33-52 92-64 8 13 40 13 48 0 59 12 89 23 92 64z';
  const line = (d, c, w = 3.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d, c) => `<path d="${d}" fill="${c}"/>`;

  const portrait = ({ skin, shade, deep, top, back = '', hair = '', brow = INK, mouth = 'M136 181q14 9 28 0', lips = deep, over = '', cloth = '', on = '' }, n) => `
<svg viewBox="2 6 296 274" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><clipPath id="hd${n}"><path d="${HEAD}"/></clipPath><clipPath id="nk${n}"><path d="M127 184h46v66h-46z"/></clipPath></defs>
  <g class="hd">${back}</g>
  ${fill('M127 184h46v66h-46z', skin)}<g clip-path="url(#nk${n})">${fill('M97 150h110v44q-26 34-58 30t-52-34z', shade)}</g>
  ${fill(SHOULDERS, top)}${cloth}
  <g class="hd">
    <ellipse cx="97" cy="142" rx="10" ry="14" fill="${skin}"/><ellipse cx="203" cy="142" rx="10" ry="14" fill="${shade}"/>
    ${fill(HEAD, shade)}<g clip-path="url(#hd${n})"><path d="${HEAD}" fill="${skin}" transform="translate(-11 -3)"/></g>
    <g class="fr">
      ${on}
      ${line('M118 122q10-6 21-2', brow, 4)}${line('M161 120q11-4 21 2', brow, 4)}
      <g class="ey"><g class="pu" fill="${INK}"><ellipse cx="129" cy="139" rx="4.6" ry="5.6"/><ellipse cx="171" cy="139" rx="4.6" ry="5.6"/></g></g>
      ${line('M151 140l-5 21q4 4 10 2', deep)}
      ${line(mouth, lips, 3.8)}
      ${over}
    </g>
    ${hair}
  </g>
</svg>`;

  /* Regular curls on an arc, so the outline stays even */
  const curls = (n, from, to, rx, ry, cy, r, c) => Array.from({ length: n }, (_, i) => { const a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; return `<circle cx="${(150 + rx * Math.cos(a)).toFixed(1)}" cy="${(cy + ry * Math.sin(a)).toFixed(1)}" r="${r}" fill="${c}"/>`; }).join('');
  const NIGHT = '#1D2430', SILVER = '#C9CED0', PLUM = '#A3349B';

  return [
    /* Ana: bob with a side parting, round collar */
    { skin: '#F3C9AE', shade: '#E3AD8C', deep: '#B9765A', lips: '#B4483F', top: '#FFFFFF',
      back: fill('M80 146c-4-62 26-100 71-100s74 38 70 100l2 58c1 9-10 13-20 12H98c-10 1-21-3-20-12z', INK),
      hair: fill('M95 142c-6-50 18-82 55-82s61 32 55 82c-4-24-15-41-34-50-14 14-44 22-66 24-5 8-8 16-10 26z', INK),
      cloth: line('M122 239q28 30 56 0', '#D5DAD8', 5) },
    /* Tim: short crop, trimmed beard, round glasses */
    { skin: '#D39A72', shade: '#BC7F58', deep: '#8C5535', top: PLUM, lips: '#F0C3A4',
      hair: fill('M93 128c-8-48 18-78 57-78s65 30 57 78l-6 2c1-18-4-30-14-37-24 6-50 6-74 0-10 7-15 19-14 37z', INK),
      on: fill('M97 140c3 17 11 26 25 27 14-7 42-7 56 0 14-1 22-10 25-27v6c0 36-24 65-53 65s-53-29-53-65z', INK),
      over: `<g fill="none" stroke="${INK}" stroke-width="3.6"><circle cx="129" cy="139" r="16.5"/><circle cx="171" cy="139" r="16.5"/><path d="M145.500 137q4.500-3 9 0M112.500 136l-13-3M187.500 136l13-3"/></g>`,
      cloth: line('M124 240q26 26 52 0', '#7F2379', 6) },
    /* Lida: centre parting and a low bun, shirt with a collar */
    { skin: '#F8D9C6', shade: '#EABDA3', deep: '#BF8068', lips: '#B4483F', top: INK, brow: '#7A2374',
      back: `<circle cx="150" cy="42" r="21" fill="${PLUM}"/>${line('M135 53q15 8 30 0', '#7F2379', 4)}`,
      hair: fill('M95 146c-9-54 17-88 55-88s64 34 55 88c-4-30-20-52-55-60-35 8-51 30-55 60z', PLUM) + line('M150 60v24', '#7F2379', 3),
      over: '<circle cx="97" cy="164" r="4.500" fill="#F5D451"/><circle cx="203" cy="164" r="4.500" fill="#F5D451"/>',
      cloth: fill('M126 236l-16 8 26 34 14-24zM174 236l16 8-26 34-14-24z', '#FFFFFF') },
    /* Gus: knitted beanie, hoodie */
    { skin: '#9A6546', shade: '#805036', deep: '#5B3522', lips: '#E8B79C', top: '#F5D451', brow: '#24140D',
      hair: fill('M95 118l-1 22 6 3 2-24zM205 118l1 22-6 3-2-24z', '#24140D') + fill('M91 112c-5-46 22-70 59-70s64 24 59 70z', '#FA5D1E') + '<rect x="86" y="96" width="128" height="27" rx="13.500" fill="#D9480F"/>' + line('M118 58q-9 14-10 32M150 50v40M182 58q9 14 10 32', '#D9480F', 3.4),
      cloth: fill('M112 242c8 34 68 34 76 0l-14-6c-6 14-42 14-48 0z', '#DDB92F') + line('M134 266v22M166 266v22', INK, 3.4) },
    /* Rita: full curls, hoop earrings, V-neck */
    { skin: '#7D4F38', shade: '#663D2A', deep: '#45271A', lips: '#E59A8B', top: '#FA5D1E', brow: NIGHT,
      back: `<ellipse cx="150" cy="128" rx="80" ry="78" fill="${NIGHT}"/>` + curls(17, 148, 392, 77, 76, 126, 20, NIGHT),
      hair: curls(8, 192, 348, 52, 42, 112, 15, NIGHT) + fill('M96 100q54-48 108 0-10-46-54-46T96 100z', NIGHT),
      over: '<g fill="none" stroke="#F5D451" stroke-width="3.600"><circle cx="95" cy="169" r="9"/><circle cx="205" cy="169" r="9"/></g>',
      cloth: fill('M126 237l24 38 24-38q-24 18-48 0z', '#7D4F38') + fill('M150 275l24-38q-10 8-24 9z', '#663D2A') },
    /* Mark: silver hair, moustache, roll-neck */
    { skin: '#EFC3A4', shade: '#DCA682', deep: '#AE7352', top: INK, brow: '#98A2A5', mouth: 'M139 188q11 5 22 0',
      hair: fill('M94 142c-7-52 16-86 56-86s63 34 56 86l-7 1c0-24-5-41-16-50-22-9-44-9-66 0-11 9-16 26-16 50z', SILVER) + line('M122 74q28-13 58 2', '#AEB6B9', 3),
      over: fill('M150 170c-7-6-20-4-27 8 9 4 20 4 27-1 7 5 18 5 27 1-7-12-20-14-27-8z', '#B9C1C4'),
      cloth: '<rect x="121" y="214" width="58" height="36" rx="13" fill="#17464A"/>' + line('M126 227h48', INK, 2.6) }
  ].map(portrait);
})();
