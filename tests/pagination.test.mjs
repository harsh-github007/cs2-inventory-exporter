import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchInventory } from '../lib/steam.mjs';
import { toCSV } from '../lib/csv.mjs';

test('a spreadsheet marker after whitespace is escaped while ordinary labels are preserved', () => {
  for (const label of [' =10', '  +3', '  -1', ' @name', '\tname', '\nname']) {
    const row = toCSV([{name: label}]).split('\r\n')[1];
    assert.ok(row.replace(/^"/, '').startsWith("'"+label));
  }
  assert.ok(toCSV([{name:'  Plain label'}]).includes('\r\n  Plain label,'));
});

const load = (...pages) => fetchInventory('76561198000000001', {
  fetchImpl: async () => {
    assert.ok(pages.length, 'unexpected page request');
    return { ok: true, status: 200, json: async () => ({ success: 1, ...pages.shift() }) };
  },
});
const assets = (...ids) => ids.map(assetid => ({assetid, classid: '1', instanceid: '0'}));

test('overlap preserves distinct IDs, quantities and order without a reported total', async () => {
  const big = '12345678901234567890';
  const result = await load(
    {assets: assets('10', big), more_items: true, last_assetid: big},
    {assets: [{...assets(big)[0], amount: '3'}, ...assets('12')]},
  );
  assert.deepEqual(result.items.map(i => [i.assetId, i.amount]), [['10', 1], [big, 3], ['12', 1]]);
  assert.equal(result.total, 3);
});

test('a missing cursor, a loop, an inconsistent count or a page limit fails the entire export', async () => {
  const first = {assets: assets('1'), total_inventory_count: 2, more_items: true, last_assetid: '1'};
  for (const pages of [
    [{...first, last_assetid: null}], [first, first], [first, {assets: assets('1')}],
    [first, {assets: assets('2'), total_inventory_count: 3}],
    [{assets: assets('1'), total_inventory_count: 0}],
    Array.from({length: 15}, (_, i) => ({more_items: true, last_assetid: String(i+1)})),
  ]) await assert.rejects(load(...pages), {code: 'incomplete', status: 502});
});
