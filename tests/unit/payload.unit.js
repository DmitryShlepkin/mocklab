const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isPayloadFile, matchesRequestPayload } = require('../../server/app/payload');
const MockStore = require('../../server/app/mock');

describe('request payload matching', () => {
  test('recognizes payload fixtures, not mock files', () => {
    assert.equal(isPayloadFile('profile.payload-1.json'), true);
    assert.equal(isPayloadFile('profile-method-post-match-1.json'), false);
  });

  test('matches a request to the payload fixture linked by match id', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-payload-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const mockPath = path.join(directory, 'profile-method-post-status-500-match-1.json');
    fs.writeFileSync(
      path.join(directory, 'profile-method-post-status-500.payload-1.json'),
      '{"id":1,"active":true}'
    );

    assert.equal(matchesRequestPayload(mockPath, { id: 1, active: true }), true);
    assert.equal(matchesRequestPayload(mockPath, { id: 2, active: true }), false);
  });

  test('does not match when the linked payload fixture is missing', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-payload-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const mockPath = path.join(directory, 'profile-method-post-match-2.json');

    assert.equal(matchesRequestPayload(mockPath, { id: 1 }), false);
  });

  test('selects a matching mock variant and otherwise uses the regular mock', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-payload-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.writeFileSync(path.join(directory, 'profile-method-post.payload-1.json'), '{"id":1}');
    fs.writeFileSync(path.join(directory, 'profile-method-post-match-1.json'), '{"variant":1}');
    fs.writeFileSync(path.join(directory, 'profile-method-post.json'), '{"variant":"default"}');

    global.mocklabOverlay = null;
    global.mocklabSequenceState = {};
    const store = new MockStore({ mockDir: directory, overlayBaseDir: path.join(directory, 'overlays') });

    assert.equal(
      store.find('/profile', {}, 'POST', 'json', { id: 1 }),
      path.join(directory, 'profile-method-post-match-1.json')
    );
    assert.equal(
      store.find('/profile', {}, 'POST', 'json', { id: 2 }),
      path.join(directory, 'profile-method-post.json')
    );
  });
});
