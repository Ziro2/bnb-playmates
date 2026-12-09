// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE MILKING MACHINE (0.15) item art. Just the machine: a clear cylinder with a soft sleeve, a hose to its motor case
//  and a collection jar that fills as it works. milkerSvg(0..1) draws it with the jar that full.
//  Used on the Toys page for any crafted cock milker (see 06-toys.js). No body, only the device.
// ════════════════════════════════════════════════════════════════════════════════════════════════
function milkerSvg(frac, running) {
  const f = Math.min(1, Math.max(0, Number(frac) || 0)), h = Math.round(68 * f), y = 204 - h, pct = Math.round(f * 100);
  const liquid = h > 0
    ? `<g clip-path="url(#mk-jar)"><rect x="26" y="${y}" width="52" height="${h}" fill="url(#mk-milk)"/><rect x="26" y="${y}" width="52" height="2.6" fill="#fff" opacity=".85"/></g>`
    : "";
  return `<svg viewBox="0 0 320 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Milking machine, jar ${pct}% full">
<defs>
<linearGradient id="mk-glass" x1="0" x2="1"><stop offset="0" stop-color="#cfe6f7" stop-opacity=".55"/><stop offset=".45" stop-color="#eaf5fc" stop-opacity=".16"/><stop offset="1" stop-color="#9ec4e0" stop-opacity=".5"/></linearGradient>
<linearGradient id="mk-sleeve" x1="0" x2="1"><stop offset="0" stop-color="#d3a983"/><stop offset=".5" stop-color="#f3d8bc"/><stop offset="1" stop-color="#c49a76"/></linearGradient>
<linearGradient id="mk-case" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2d34"/><stop offset="1" stop-color="#121216"/></linearGradient>
<linearGradient id="mk-milk" x1="0" x2="1"><stop offset="0" stop-color="#eadfc8"/><stop offset=".5" stop-color="#fffaf0"/><stop offset="1" stop-color="#ded1b4"/></linearGradient>
<clipPath id="mk-jar"><rect x="26" y="136" width="52" height="68" rx="9"/></clipPath>
</defs>
<ellipse cx="160" cy="230" rx="142" ry="8" fill="#000" opacity=".3"/>
<path d="M152 214 C 160 238, 200 238, 208 192" stroke="#0b0b0e" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M152 214 C 160 238, 200 238, 208 192" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.8 -1.8)"/>
<path d="M82 216 C 30 240, 4 172, 46 126" stroke="#0b0b0e" stroke-width="8" fill="none" stroke-linecap="round"/>
<path d="M82 216 C 30 240, 4 172, 46 126" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.6 -1.6)"/>
<path d="M214 102 q0 -28 28 -28 q28 0 28 28" stroke="#2a2a31" stroke-width="7" fill="none" stroke-linecap="round"/>
<rect x="190" y="102" width="104" height="104" rx="9" fill="url(#mk-case)" stroke="#9c9caa" stroke-width="2.5"/>
<rect x="190" y="130" width="104" height="3.5" fill="#9c9caa" opacity=".45"/>
<rect x="205" y="118" width="15" height="9" rx="2" fill="#b9b9c6"/><rect x="264" y="118" width="15" height="9" rx="2" fill="#b9b9c6"/>
<circle cx="224" cy="168" r="13" fill="#202026" stroke="#b9b9c6" stroke-width="2"/><path d="M224 158 v8" stroke="#e8c86a" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="268" cy="162" r="4.6" fill="${running ? "#7bd88f" : "#e8c86a"}"/><rect x="252" y="176" width="32" height="6" rx="3" fill="#2d2d36"/>
<text x="242" y="198" font-size="8" text-anchor="middle" fill="#b9b9c6" font-family="'Hanken Grotesk',system-ui,sans-serif" letter-spacing="1.6">MILKER</text>
<rect x="76" y="44" width="68" height="168" rx="26" fill="url(#mk-glass)" stroke="#9ec4e0" stroke-width="2"/>
<path d="M90 62 H130 C130 94 120 104 120 126 C120 148 130 160 130 190 H90 C90 160 100 148 100 126 C100 104 90 94 90 62 Z" fill="url(#mk-sleeve)"/>
<path d="M92 76 H128 M94 90 H126 M99 104 H121 M99 148 H121 M94 162 H126 M92 176 H128" stroke="#b88a66" stroke-width="1.4" opacity=".55" fill="none"/>
<ellipse cx="110" cy="62" rx="20" ry="5" fill="#b98f6b"/>
<rect x="84" y="56" width="6" height="140" rx="3" fill="#fff" opacity=".42"/>
<rect x="70" y="30" width="80" height="22" rx="9" fill="#15151a" stroke="#4a4a56"/>
<rect x="70" y="204" width="80" height="20" rx="9" fill="#15151a" stroke="#4a4a56"/>
<rect x="146" y="209" width="14" height="9" rx="3" fill="#b9b9c6"/>
<rect x="26" y="136" width="52" height="68" rx="9" fill="#d9eaf7" fill-opacity=".14"/>
${liquid}
<rect x="26" y="136" width="52" height="68" rx="9" fill="none" stroke="#9ec4e0" stroke-width="2"/>
<path d="M66 187 h8 M66 170 h8 M66 153 h8" stroke="#9ec4e0" stroke-width="1.6" opacity=".7"/>
<rect x="31" y="142" width="4" height="56" rx="2" fill="#fff" opacity=".45"/>
<rect x="22" y="126" width="60" height="14" rx="5" fill="#15151a" stroke="#4a4a56"/>
</svg>`;
}
// The machine as worn: a belt with a control pod at the hip, a hose, and the clear cylinder hanging from the belt.
// 260 x 290, belt across the top. 29-items.js draws this onto the body-sized picture the game wears.
function wornMilkerSvg() {
  return `<svg width="260" height="290" viewBox="0 0 260 290" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="wk-glass" x1="0" x2="1"><stop offset="0" stop-color="#cfe6f7" stop-opacity=".6"/><stop offset=".45" stop-color="#eaf5fc" stop-opacity=".16"/><stop offset="1" stop-color="#9ec4e0" stop-opacity=".55"/></linearGradient>
<linearGradient id="wk-sleeve" x1="0" x2="1"><stop offset="0" stop-color="#d3a983"/><stop offset=".5" stop-color="#f3d8bc"/><stop offset="1" stop-color="#c49a76"/></linearGradient>
<linearGradient id="wk-belt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34343c"/><stop offset="1" stop-color="#17171c"/></linearGradient>
</defs>
<path d="M44 82 C 44 124, 112 98, 124 112" stroke="#0b0b0e" stroke-width="8" fill="none" stroke-linecap="round"/>
<path d="M44 82 C 44 124, 112 98, 124 112" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.5 -1.5)"/>
<rect x="2" y="8" width="256" height="28" rx="9" fill="url(#wk-belt)" stroke="#4a4a56" stroke-width="2"/>
<path d="M12 22 H248" stroke="#6a6a78" stroke-width="1.4" stroke-dasharray="5 4" opacity=".7"/>
<rect x="110" y="5" width="40" height="34" rx="7" fill="none" stroke="#b9b9c6" stroke-width="3.2"/><rect x="127" y="5" width="6" height="34" fill="#b9b9c6"/>
<rect x="16" y="34" width="60" height="46" rx="9" fill="#17171c" stroke="#9c9caa" stroke-width="2.2"/>
<circle cx="36" cy="58" r="9" fill="#202026" stroke="#b9b9c6" stroke-width="1.8"/><path d="M36 51 v6" stroke="#e8c86a" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="62" cy="48" r="4.4" fill="#e8c86a"/><rect x="50" y="64" width="20" height="5" rx="2.5" fill="#2d2d36"/>
<rect x="96" y="92" width="68" height="20" rx="8" fill="#15151a" stroke="#4a4a56"/>
<rect x="100" y="106" width="60" height="152" rx="22" fill="url(#wk-glass)" stroke="#9ec4e0" stroke-width="2"/>
<path d="M109 118 H151 C151 150 140 160 140 183 C140 206 151 216 151 246 H109 C109 216 120 206 120 183 C120 160 109 150 109 118 Z" fill="url(#wk-sleeve)"/>
<path d="M111 132 H149 M113 146 H147 M119 160 H141 M119 206 H141 M113 220 H147 M111 234 H149" stroke="#b88a66" stroke-width="1.4" opacity=".55" fill="none"/>
<rect x="106" y="112" width="5" height="140" rx="2.5" fill="#fff" opacity=".42"/>
<rect x="96" y="252" width="68" height="20" rx="8" fill="#15151a" stroke="#4a4a56"/>
</svg>`;
}
export { milkerSvg, wornMilkerSvg };
