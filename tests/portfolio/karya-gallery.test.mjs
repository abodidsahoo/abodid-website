import test from 'node:test';
import assert from 'node:assert/strict';
import { planKaryaGallery } from '../../src/lib/karyaGallery.mjs';

test('workshop reference has eleven images, three rows, and one two-row portrait', () => {
  const plan = planKaryaGallery(Array.from({length: 11}, (_, index) => ({portrait: index === 0})));
  assert.equal(plan.columns, 4);
  assert.deepEqual(plan.pages, [{indices: Array.from({length:11}, (_, i) => i), tallIndex: 0, rows: 3}]);
});

test('all photographs survive packing and never create a fourth row', () => {
  for (const narrow of [false, true]) for (const portraits of ['none', 'all', 'mixed']) for (let count = 1; count <= 60; count++) {
    const photos = Array.from({length:count}, (_, index) => ({portrait: portraits === 'all' || (portraits === 'mixed' && index % 4 === 2)}));
    const {columns, pages} = planKaryaGallery(photos, narrow);
    const indices = pages.flatMap(page => page.indices);
    assert.deepEqual([...indices].sort((a,b)=>a-b), Array.from({length:count}, (_, i) => i));
    assert.equal(new Set(indices).size, count);
    for (const page of pages) {
      assert.ok(page.rows <= 3);
      assert.ok(page.indices.length <= 11);
      assert.ok(page.indices.length + Number(page.tallIndex !== -1) <= columns * page.rows);
      if (page.tallIndex !== -1) {
        assert.ok(photos[page.tallIndex].portrait);
        assert.equal(page.indices[0], page.tallIndex);
      }
    }
  }
});

test('empty collections are safe and narrow layouts use two columns', () => {
  assert.deepEqual(planKaryaGallery([]).pages, []);
  assert.equal(planKaryaGallery([{portrait:false}], true).columns, 2);
});
