const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const Mocklab = require('../../server');

const createMocklab = (files, t) => {
  const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-response-headers-'));
  t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(mockDir, file), content);
  }

  global.mocklabOverlay = null;
  global.mocklabRequestHistory = [];
  global.mocklabSequenceState = {};
  const mocklab = new Mocklab({
    mockDir,
    overlayBaseDir: path.join(mockDir, 'overlays'),
    cliConfig: {}
  });
  mocklab.setupRoutes();
  return mocklab.app;
};

describe('Response headers', () => {
  test('sidecar headers override defaults without being selected as the mock body', async t => {
    const app = createMocklab({
      'plain.json': '{"ok":true}',
      'plain.headers.json': JSON.stringify({
        'Content-Type': 'text/plain',
        'X-Mock-Header': 'applied'
      }),
      'plain-method-get.headers.json': '{"X-Invalid-Method":"ignored"}',
      'plain-status-200.headers.json': '{"X-Invalid-Status":"ignored"}'
    }, t);

    const response = await request(app).get('/plain').expect(200);

    assert.match(response.headers['content-type'], /^text\/plain(?:;|$)/);
    assert.equal(response.headers['x-mock-header'], 'applied');
    assert.equal(response.headers['x-invalid-method'], undefined);
    assert.equal(response.headers['x-invalid-status'], undefined);
    assert.equal(response.text, '{"ok":true}');
  });

  test('applies matching method/status subsets and ignores extra or mismatched settings', async t => {
    const app = createMocklab({
      'subset-method-post-status-201.json': '{"ok":true}',
      'subset.headers.json': '{"X-General":"yes"}',
      'subset-method-post.headers.json': '{"X-Method":"yes"}',
      'subset-status-201.headers.json': '{"X-Status":"yes"}',
      'subset-method-post-status-201.headers.json': '{"X-Exact":"yes"}',
      'subset-method-post-status-202.headers.json': '{"X-Wrong-Status":"ignored"}',
      'methodOnly-method-post.json': '{"ok":true}',
      'methodOnly-method-post-status-200.headers.json': '{"X-Extra-Status":"ignored"}'
    }, t);

    const matching = await request(app).post('/subset').expect(201);
    assert.equal(matching.headers['x-general'], 'yes');
    assert.equal(matching.headers['x-method'], 'yes');
    assert.equal(matching.headers['x-status'], 'yes');
    assert.equal(matching.headers['x-exact'], 'yes');
    assert.equal(matching.headers['x-wrong-status'], undefined);

    const extraSetting = await request(app).post('/methodOnly').expect(200);
    assert.equal(extraSetting.headers['x-extra-status'], undefined);
  });
});
