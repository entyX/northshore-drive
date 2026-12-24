import test from 'node:test'; import assert from 'node:assert/strict'; import { detailBytes } from '../src/ground-detail.js';
const px = detailBytes(), S = Math.sqrt(px.length / 4), names = ['grass', 'soil', 'concrete'], at = (x, y, c) => px[(((y + S) % S) * S + ((x + S) % S)) * 4 + c];
test('the close-up pattern averages to middle grey, so distant ground keeps its colour', () => { names.forEach((n, c) => { let m = 0; for (let i = c; i < px.length; i += 4) m += px[i]; m /= S * S; assert.ok(Math.abs(m - 127.5) < 2.5, `${n} averages ${m.toFixed(1)}`); }); });
test('each pattern has visible detail and repeats without a seam', () => { names.forEach((n, c) => {
  let v = 0, inner = 0, seam = 0; for (let i = c; i < px.length; i += 4) v += (px[i] - 127.5) ** 2; for (let k = 0; k < S; k++) { seam += Math.abs(at(0, k, c) - at(-1, k, c)) + Math.abs(at(k, 0, c) - at(k, -1, c)); inner += Math.abs(at(200, k, c) - at(199, k, c)) + Math.abs(at(k, 300, c) - at(k, 299, c)); }
  assert.ok(Math.sqrt(v / S / S) > 8, `${n} is flat`); assert.ok(seam < inner * 1.25, `${n} has a seam: ${(seam / inner).toFixed(2)}`); }); });
test('it is the same every time', () => assert.deepEqual(detailBytes(), px));
