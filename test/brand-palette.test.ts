import assert from 'node:assert/strict';
import test from 'node:test';
import {colorDistance, generatePalette} from '../lib/brand-palette.ts';
import {wcagRatio} from '../lib/tokens.ts';

const bases = ['#ffffff', '#fafafa', '#faf6ee', '#ffff00', '#d1d5db'];
const keys = ['accent', 'bg', 'border', 'code', 'danger', 'muted', 'soft', 'text'];
const backgrounds = ['bg', 'code', 'soft'] as const;
const foregrounds = [['text', 7], ['muted', 4.5], ['accent', 4.5], ['danger', 4.5]] as const;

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
