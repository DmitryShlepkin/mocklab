const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

describe('filter helpers', () => {
  test('toggles filters with additive selection', async () => {
    const { toggleFilter } = await import('../../ui/filterHelpers.mjs');

    assert.deepEqual(toggleFilter(['ALL'], 'GET', true), ['GET']);
    assert.deepEqual(toggleFilter(['GET'], 'POST', true), ['GET', 'POST']);
    assert.deepEqual(toggleFilter(['GET', 'POST'], 'GET', true), ['POST']);
    assert.deepEqual(toggleFilter(['GET'], 'GET', true), ['ALL']);
    assert.deepEqual(toggleFilter(['GET', 'POST'], 'ALL', true), ['ALL']);
    assert.deepEqual(toggleFilter(['GET'], 'POST', false), ['POST']);
  });

  test('matches exact and grouped status filters', async () => {
    const { matchesStatusFilter } = await import('../../ui/filterHelpers.mjs');

    assert.equal(matchesStatusFilter(204, '2XX'), true);
    assert.equal(matchesStatusFilter(302, '2XX'), false);
    assert.equal(matchesStatusFilter(404, 404), true);
    assert.equal(matchesStatusFilter(401, 404), false);
    assert.equal(matchesStatusFilter(503, '5XX'), true);
  });
});
