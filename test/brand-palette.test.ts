import assert from 'node:assert/strict';
import test from 'node:test';
import {colorDistance, generatePalette} from '../lib/brand-palette.ts';
import {shadeOps} from '../lib/charts-base.ts';
import {mixHex, pickShadeInk} from '../lib/shade-ink.ts';
import {luminance, SHADES, wcagRatio} from '../lib/tokens.ts';

const bases = ['#ffffff', '#fafafa', '#faf6ee', '#ffff00', '#d1d5db'];
const keys = ['accent', 'bg', 'border', 'code', 'danger', 'muted', 'soft', 'text'];
const backgrounds = ['bg', 'code', 'soft'] as const;
const foregrounds = [['text', 7], ['muted', 4.5], ['accent', 4.5], ['danger', 4.5]] as const;

function hueAndChroma(hex: string) {
  const linearChannel = (i: number) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const r = linearChannel(1);
  const g = linearChannel(3);
  const b = linearChannel(5);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const labB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {hue: Math.atan2(labB, a) * 180 / Math.PI, chroma: Math.hypot(a, labB)};
}

function assertHueFollows(colour: string, source: string, tolerance: number, label: string) {
  const {hue, chroma} = hueAndChroma(colour);
  assert.ok(chroma >= 0.005, `${label}: ${colour} has too little chroma to compare hues`);
  const delta = Math.abs(hue - hueAndChroma(source).hue);
  const distance = Math.min(delta, 360 - delta);
  assert.ok(distance <= tolerance, `${label}: ${colour} is ${distance}° from ${source} (maximum ${tolerance}°)`);
}

for (const base of bases) {
  test(`D2 palette properties for all 4096 main colours on ${base}`, () => {
    for (let i = 0; i < 4096; i++) {
      const rgb = i.toString(16).padStart(3, '0');
      const main = `#${rgb.replace(/./g, '$&$&')}`;
      const {light, dark} = generatePalette({main, base});
      assert.equal(light.bg, base, main);
      for (const [side, palette] of Object.entries({light, dark})) {
        const label = `${main} on ${base} (${side})`;
        assert.deepEqual(Object.keys(palette).sort(), keys, label);
        const colours = Object.values(palette);
        assert.equal(new Set(colours).size, 8, `${label}: ${colours.join(', ')}`);
        for (const colour of colours) assert.match(colour, /^#[0-9a-f]{6}$/, label);
        for (const [fg, minimum] of foregrounds) {
          for (const bg of backgrounds) {
            const ratio = wcagRatio(palette[fg], palette[bg]);
            assert.ok(ratio >= minimum, `${label}: ${fg} on ${bg} is ${ratio}:1 (minimum ${minimum}:1)`);
          }
        }
      }
    }
  });
}

test('palette generation is deterministic and defaults to a white base', () => {
  const input = {main: '#0f766e'};
  const first = generatePalette(input);
  assert.deepEqual(generatePalette(input), first);
  assert.deepEqual(generatePalette({...input, base: '#ffffff'}), first);
  assert.equal(first.light.bg, '#ffffff');
});

test('uppercase hex input produces the same lowercase palette', () => {
  assert.deepEqual(generatePalette({main: '#0F766E', base: '#FAF6EE'}),
    generatePalette({main: '#0f766e', base: '#faf6ee'}));
});

test('accent keeps a readable main and adjusts #5eead4 on white', () => {
  assert.equal(generatePalette({main: '#0f766e'}).light.accent, '#0f766e');
  const {light, dark} = generatePalette({main: '#5eead4'});
  assert.equal(light.accent, '#047769');
  assert.equal(dark.accent, '#5eead4');
});

test('orange soft and danger colours on white are fixed on both sides', () => {
  const {light, dark} = generatePalette({main: '#f97316'});
  assert.deepEqual([light.soft, light.danger], ['#fde2d4', '#b91c1c']);
  assert.deepEqual([dark.soft, dark.danger], ['#482b1c', '#ff6764']);
});

test('accent follows the OKLCH hue of a chromatic main on both sides', () => {
  for (const main of ['#5eead4', '#f97316', '#9142e5']) {
    for (const [side, {accent}] of Object.entries(generatePalette({main}))) {
      assertHueFollows(accent, main, 2, `${main} (${side} accent)`);
    }
  }
});

test('the light neutral colours are tinted on #faf6ee', () => {
  const {light: {text, muted, border, code}} = generatePalette({main: '#0f766e', base: '#faf6ee'});
  assert.deepEqual({text, muted, border, code}, {
    text: '#24211b', muted: '#66625c', border: '#d2cfc7', code: '#f3efe7',
  });
});

test('neutral colours follow the OKLCH hue of a chromatic base on both sides', () => {
  for (const base of ['#ffff00', '#bce3ff']) {
    for (const [side, palette] of Object.entries(generatePalette({main: '#0f766e', base}))) {
      for (const token of ['bg', 'text', 'muted', 'border', 'code'] as const) {
        // Roundoff can shift the hue more for these low-chroma colours.
        assertHueFollows(palette[token], base, 8, `${base} (${side} ${token})`);
      }
    }
  }
});

test('text reaches 7:1 on all three light backgrounds with base #52d021', () => {
  const {light} = generatePalette({main: '#9142e5', base: '#52d021'});
  for (const bg of backgrounds) {
    const ratio = wcagRatio(light.text, light[bg]);
    assert.ok(ratio >= 7, `text on ${bg} is ${ratio}:1 (minimum 7:1)`);
  }
});

test('black accent can move lighter to avoid colliding with text on #ababab', () => {
  const {light} = generatePalette({main: '#000000', base: '#ababab'});
  assert.equal(light.bg, '#ababab');
  assert.equal(light.text, '#000000');
  assert.equal(light.accent, '#010101');
});

test('the gray #222222 accent and text have distinct colours with the default base', () => {
  const {light, dark} = generatePalette({main: '#222222'});
  assert.equal(new Set(Object.values(light)).size, 8);
  assert.equal(new Set(Object.values(dark)).size, 8);
});

test('a dark base reports how to use a dark appearance over the page', () => {
  assert.throws(() => generatePalette({main: '#0f766e', base: '#111111'}), (error: Error) => {
    assert.match(error.message, /base.*#111111/);
    assert.match(error.message, /base.*外し/);
    assert.match(error.message, /appearance: 'dark'/);
    assert.match(error.message, /transparent: true/);
    assert.match(error.message, /base.*残したまま.*直りません/);
    return true;
  });
});

test('invalid hex colours report the field and input value', () => {
  assert.throws(() => generatePalette({main: 'red'}), /main.*red/);
  assert.throws(() => generatePalette({main: '#0f766e', base: '#fff'}), /base.*#fff/);
});

test('danger starts from its fixed red and darkens for contrast on #d1d5db', () => {
  const {light} = generatePalette({main: '#0f766e', base: '#d1d5db'});
  assert.equal(light.danger, '#a1000b');
  assert.ok(wcagRatio(light.danger, light.bg) >= 4.5);
  const withRedAccent = generatePalette({main: '#b91c1c'}).light;
  assert.equal(withRedAccent.danger, '#b91c1c');
  assert.notEqual(withRedAccent.accent, withRedAccent.danger);
});

test('colorDistance returns Euclidean distance in OKLab', () => {
  assert.equal(colorDistance('#abcdef', '#abcdef'), 0);
  const distance = colorDistance('#ff0000', '#00ff00');
  assert.ok(Math.abs(distance - 0.519813) < 0.000001);
  assert.equal(distance, colorDistance('#00ff00', '#ff0000'));
});

test('palette shade labels pass both contrast measures across all chart and pyramid opacities', () => {
  const opacities = new Set([
    ...Array.from({length: 6}, (_, i) => shadeOps(i + 1)).flat(),
    ...Array.from({length: 9}, (_, i) => (i + 1) / 10),
    0.1, 0.2, 0.3, ...SHADES,
  ]);
  let noCandidate = 0, checked = 0;
  for (const base of bases) {
    for (let i = 0; i < 4096; i++) {
      const main = '#' + [...i.toString(16).padStart(3, '0')].map(c => c.repeat(2)).join('');
      for (const colors of Object.values(generatePalette({main, base}))) {
        const {bg, accent, text} = colors;
        const bgLum = luminance(bg), accentLum = luminance(accent), textLum = luminance(text);
        for (const opacity of opacities) {
          const rounded = luminance(mixHex(bg, accent, opacity));
          const unrounded = bgLum * (1 - opacity) + accentLum * opacity;
          const eligible = (lum: number) => Math.abs(lum - rounded) >= 70 && Math.abs(lum - unrounded) >= 70;
          if (!eligible(bgLum) && !eligible(textLum)) noCandidate++;
          const chosen = pickShadeInk(colors, opacity);
          assert.ok(eligible(chosen === 'bg' ? bgLum : textLum), `${main} on ${base}, ${bg}, opacity ${opacity}: ${chosen}`);
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 696_320);
  assert.equal(noCandidate, 0);
});

test('shade mixing rounds each RGB channel before measuring contrast', () => {
  assert.equal(mixHex('#191919', '#06c755', 0.6), '#0e813d');
});

test('shade ink uses the greater WCAG ratio, breaks ties toward bg, and falls back to the greater gap', () => {
  assert.equal(pickShadeInk({bg: '#000000', text: '#ffffff', accent: '#808080'}, 1), 'bg');
  assert.equal(pickShadeInk({bg: '#ffffff', text: '#000000', accent: '#808080'}, 1), 'text');
  assert.equal(pickShadeInk({bg: '#000000', text: '#000000', accent: '#808080'}, 1), 'bg');
  assert.equal(pickShadeInk({bg: '#444444', text: '#999999', accent: '#555555'}, 1), 'text');
});

test('shade ink compares WCAG ratios on the rounded fill when both inks qualify', () => {
  // Both inks qualify. The rounded #686868 favours bg, while truncating to #676767 favours text.
  assert.equal(pickShadeInk({bg: '#000000', text: '#d2d2d2', accent: '#cfcfcf'}, 0.5), 'bg');
});

test('shade ink falls back to bg when both inks fall short by the same amount', () => {
  assert.equal(pickShadeInk({bg: '#000000', text: '#222222', accent: '#111111'}, 1), 'bg');
});
