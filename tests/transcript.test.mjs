import assert from 'node:assert/strict';
import test from 'node:test';
import { anchorFromHash, browserStorage, cueIndexAt, cueShareUrl } from '../packages/vue/src/components/transcript/cueTime.js';

test('cue intervals support exact ends while preserving the legacy gap hold', () => {
  const cues = [{ start: 1, end: 2 }, { start: 4, end: 6 }];
  assert.equal(cueIndexAt(cues, 0), -1);
  assert.equal(cueIndexAt(cues, 3), 0);
  assert.equal(cueIndexAt(cues, 3, { respectEnd: true }), -1);
  assert.equal(cueIndexAt(cues, 2, { respectEnd: true }), -1);
  assert.equal(cueIndexAt(cues, 4, { respectEnd: true }), 1);
  assert.equal(cueIndexAt(cues, 6, { respectEnd: true }), -1);
  assert.equal(cueIndexAt(cues, NaN), -1);
});

test('sharing retains fractional onset and a cue hash', () => {
  const url = new URL(cueShareUrl('http://localhost/b1/001/?filter=x#old', { start: 5.125, anchor: 'c2-2' }));
  assert.equal(url.searchParams.get('t'), '5.125');
  assert.equal(url.searchParams.has('filter'), false);
  assert.equal(url.hash, '#c2-2');
});

test('malformed fragments and blocked browser storage stay safe', () => {
  assert.equal(anchorFromHash('#%E0%A4%A'), null);
  assert.equal(anchorFromHash('#c2.2'), 'c2-2');
  assert.equal(browserStorage({ get localStorage() { throw new Error('denied'); } }), null);
});
