// Spike: what an OKLab distance between accent and danger / muted / text looks like, light and dark (ADR 0091 D4 thresholds).
//   node spikes/brand-palette/thresholds.ts out.html   (then open the page; the counts are printed)
import fs from 'node:fs';
import {wcagRatio} from '../../lib/tokens.ts';
import {distance, generate} from './generate.ts';
const hex=[...Array(12)].map((_,i)=>Math.round(i*255/11).toString(16).padStart(2,'0'));
type Row={main:string;side:'light'|'dark';d:number;a:string;b:string;bg:string;text:string};
let html='<body style="margin:16px;font:14px sans-serif;background:#fff;width:1460px">';
for (const other of ['danger','muted','text'] as const) {
  html+=`<h3>accent / ${other}</h3><div style="display:flex;gap:16px">`;
  for (const side of ['light','dark'] as const) {
    const rows:Row[]=[];
    for(const r of hex)for(const gg of hex)for(const b of hex){const main='#'+r+gg+b;const p=generate(main)[side];rows.push({main,side,d:distance(p.accent,p[other]),a:p.accent,b:p[other],bg:p.bg,text:p.text});}
    html+=`<div style="background:${rows[0]!.bg};padding:8px;width:700px">`;
    for (const t of [0.02,0.04,0.05,0.06,0.08,0.1,0.12,0.15]) {
      const near=rows.filter(x=>Math.abs(x.d-t)<0.004).sort((x,y)=>Math.abs(x.d-t)-Math.abs(y.d-t)).slice(0,3);
      html+=`<div style="display:flex;align-items:center;height:30px;color:${rows[0]!.text}"><span style="width:52px">${t}</span>`+near.map(x=>`<span style="width:212px;display:flex;align-items:center"><i style="width:30px;height:20px;background:${x.a}"></i><i style="width:30px;height:20px;background:${x.b};margin-right:6px"></i><b style="color:${x.a}">強調</b>&nbsp;<b style="color:${x.b}">比較</b>&nbsp;<small>${x.main}</small></span>`).join('')+'</div>';
    }
    html+='</div>';
    for(const t of [0.05,0.06,0.08,0.1,0.12]) console.log(other,side,'<',t,rows.filter(x=>x.d<t).length+'/'+rows.length);
  }
  html+='</div>';
}

// Near-black accents are far from `text` in OKLab but look the same: the second condition of D4 for `text`.
const BLACK = 1.15;
const warns = (accent: string, text: string) => distance(accent, text) < 0.1 || wcagRatio(accent, '#000000') < BLACK;
const fine: string[] = [];
for (let r = 0; r < 60; r += 5) for (let gg = 0; gg < 60; gg += 5) for (let b = 0; b < 60; b += 5) fine.push(`#${[r, gg, b].map(v => v.toString(16).padStart(2, '0')).join('')}`);
const coarse = hex.flatMap(r => hex.flatMap(gg => hex.map(b => `#${r}${gg}${b}`)));
for (const [name, set] of [['1728 mains', coarse], ['near-black mains', fine]] as const) for (const side of ['light', 'dark'] as const) {
  const p = set.map(m => generate(m)[side]);
  console.log(`text ${side}, ${name}: distance alone ${p.filter(x => distance(x.accent, x.text) < 0.1).length}, with the black condition ${p.filter(x => warns(x.accent, x.text)).length} of ${set.length}`);
}
for (const main of ['#000000', '#020617', '#000814', '#03071e', '#00000a', '#0a0a0a', '#111111', '#0b2545', '#000080', '#1f6e73']) {
  const {accent, text} = generate(main).light;
  console.log(main, `light distance ${distance(accent, text).toFixed(3)}, ratio to black ${wcagRatio(accent, '#000000').toFixed(3)}, warns ${warns(accent, text)}`);
}
html += '<h3>near-black accents beside text (light), by ratio to #000000</h3>';
for (const at of [1.02, 1.05, 1.07, 1.1, 1.12, 1.15, 1.2]) {
  const near = fine.filter(m => distance(m, '#222222') >= 0.1 && Math.abs(wcagRatio(m, '#000000') - at) < 0.006);
  html += `<div style="display:flex;height:30px;align-items:center"><span style="width:52px">${at}</span>${[0, 1, 2, 3, 4].map(i => near[Math.floor(i * near.length / 5)]).map(m => m ? `<span style="width:240px"><b style="color:${m}">強調</b> <b style="color:#222222">比較</b> <small>${m}</small></span>` : '').join('')}</div>`;
}
fs.writeFileSync(process.argv[2]!, html);
