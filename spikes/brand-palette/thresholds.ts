// Spike: what an OKLab distance between accent and danger / muted / text looks like, light and dark (ADR 0091 D4 thresholds).
//   node spikes/brand-palette/thresholds.ts out.html   (then open the page; the counts are printed)
import fs from 'node:fs';
import {wcagRatio} from '../../lib/tokens.ts';
import {distance, generate, oklch} from './generate.ts';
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
fs.writeFileSync(process.argv[2]!,html);

// Near-black and near-white neutral accents are far from `text` in OKLab but look the same: the extra condition of D4.
const same = (accent: string, text: string) => distance(accent, text) < 0.1 || (oklch(accent)[1] < 0.03 && wcagRatio(accent, text) < 1.35);
for (const side of ['light', 'dark'] as const) {
  let by = 0, both = 0;
  const added: string[] = [];
  for (const r of hex) for (const gg of hex) for (const b of hex) {
    const main = `#${r}${gg}${b}`, p = generate(main)[side], near = distance(p.accent, p.text) < 0.1;
    if (near) by++;
    if (same(p.accent, p.text)) { both++; if (!near) added.push(main); }
  }
  console.log(`text ${side}: distance < 0.1 ${by}, with the neutral condition ${both}, added ${added.join(' ') || 'none'}`);
}
for (const main of ['#000000', '#050505', '#0a0a0a', '#0c0c0c', '#111111', '#222222', '#0b2545', '#1f6e73', '#ffffff']) {
  const p = generate(main);
  console.log(main, (['light', 'dark'] as const).map(s => `${s} ${distance(p[s].accent, p[s].text).toFixed(3)} ratio ${wcagRatio(p[s].accent, p[s].text).toFixed(2)} warns ${same(p[s].accent, p[s].text)}`).join('; '));
}
