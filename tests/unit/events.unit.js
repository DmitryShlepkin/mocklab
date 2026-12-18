const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const Events = require('../../server/app/events');
const { defaultConfiguration } = require('../../server/app/configuration');

const createEvents = (mockDir, configurationPath) => {
  global.mocklabOverlay = null;
  global.mocklabRequestHistory = [];
  return new Events({
    config: {
      ...defaultConfiguration,
      port: 3232,
      host: 'localhost',
      historyLimit: 200,
      skipDisplayFor: []
    },
    configurationPath,
    overlayBaseDir: mockDir,
    mockDir,
    resetSequenceStateForOverlay() {}
  });
};

describe('/__events', () => {
  test('sends a JSON snapshot over the event stream', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);
    const server = events.app.listen(0);
    t.after(() => server.close());
    const port = server.address().port;

    await new Promise((resolve, reject) => {
      const eventRequest = http.get({ port, path: '/__events' }, response => {
        assert.equal(response.headers['content-type'], 'text/event-stream');
        response.once('data', chunk => {
          try {
            const dataLine = chunk.toString().split('\n').find(line => line.startsWith('data: '));
            const message = JSON.parse(dataLine.slice(6));
            assert.equal(message.type, 'snapshot');
            assert.deepEqual(message, { type: 'snapshot', history: [], overlay: null, overlays: [] });
            resolve();
          } catch (error) {
            reject(error);
          } finally {
            eventRequest.destroy();
          }
        });
      });
      eventRequest.once('error', error => {
        if (error.code !== 'ECONNRESET') reject(error);
      });
    });
  });

  test('accepts JSON action messages and returns JSON', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);

    global.mocklabRequestHistory = [{ uri: '/users/1' }];
    const response = await request(events.app)
      .post('/__events')
      .send({ type: 'clear-history' });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true });
    assert.deepEqual(global.mocklabRequestHistory, []);
  });

  test('saves valid settings and applies history limit changes immediately', async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const mockDir = path.join(directory, 'mocks');
    fs.mkdirSync(mockDir);
    const configPath = path.join(directory, 'config.json');
    const events = createEvents(mockDir, configPath);
    global.mocklabRequestHistory = Array.from({ length: 101 }, (_, id) => ({ id }));

    const response = await request(events.app)
      .post('/__events')
      .send({
        type: 'save-config',
        configuration: {
          historyLimit: 100,
          delay: 5,
          skipDisplayFor: ['/health'],
          ui: {
            methodFilters: ['ALL', 'GET', 'POST'],
            statusCodeFilters: ['ALL', '2XX', 418, '5XX']
          }
        }
      });

    assert.equal(response.status, 200);
    assert.equal(global.mocklabRequestHistory.length, 100);
    assert.equal(global.mocklabRequestHistory[0].id, 0);
    assert.deepEqual(events.mocklab.config.skipDisplayFor, ['/health']);
    assert.equal(events.mocklab.config.delay, 5);
    assert.deepEqual(events.mocklab.config.ui, {
      methodFilters: ['ALL', 'GET', 'POST'],
      statusCodeFilters: ['ALL', '2XX', 418, '5XX']
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), {
      historyLimit: 100,
      delay: 5,
      skipDisplayFor: ['/health'],
      ui: {
        methodFilters: ['ALL', 'GET', 'POST'],
        statusCodeFilters: ['ALL', '2XX', 418, '5XX']
      }
    });

    const loaded = await request(events.app)
      .post('/__events')
      .send({ type: 'get-config' });
    assert.equal(loaded.status, 200);
    assert.deepEqual(loaded.body.configuration.ui, {
      methodFilters: ['ALL', 'GET', 'POST'],
      statusCodeFilters: ['ALL', '2XX', 418, '5XX']
    });

    const defaults = await request(events.app)
      .post('/__events')
      .send({
        type: 'save-config',
        configuration: {
          historyLimit: 200,
          delay: 0,
          skipDisplayFor: [],
          ui: defaultConfiguration.ui
        }
      });
    assert.equal(defaults.status, 200);
    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), {});
    assert.equal(events.mocklab.config.delay, 0);

    const invalid = await request(events.app)
      .post('/__events')
      .send({ type: 'save-config', configuration: { historyLimit: 99, skipDisplayFor: [] } });
    assert.equal(invalid.status, 400);
  });

  test('rejects unknown message types with a JSON error', async () => {
    const events = createEvents(os.tmpdir());
    const response = await request(events.app)
      .post('/__events')
      .send({ type: 'unknown' });

    assert.equal(response.status, 400);
    assert.equal(response.headers['content-type'].startsWith('application/json'), true);
    assert.deepEqual(response.body, { ok: false, error: 'Unknown message type: unknown' });
  });

  test('writes add-mock content from the JSON message', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);

    const response = await request(events.app)
      .post('/__events')
      .send({
        type: 'add-mock',
        uri: '/users/1',
        method: 'GET',
        content: { id: 1, name: 'Example' }
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(mockDir, 'users/1.json'), 'utf8')), {
      id: 1,
      name: 'Example'
    });
  });

  test('lists mock locations using exact, index, wildcard, and query-param rules', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);

    const basic = await request(events.app)
      .post('/__events')
      .send({ type: 'mock-locations', uri: '/test' });
    assert.deepEqual(basic.body.locations, ['/test.json', '/test/index.json', '/[*].json']);

    const post = await request(events.app)
      .post('/__events')
      .send({ type: 'mock-locations', uri: '/test', method: 'POST' });
    assert.deepEqual(post.body.locations, [
      '/test-method-post.json',
      '/test/index-method-post.json',
      '/[*]-method-post.json'
    ]);

    const query = await request(events.app)
      .post('/__events')
      .send({ type: 'mock-locations', uri: '/test?first=one&second=two', method: 'POST' });
    assert.deepEqual(query.body.locations, [
      '/test/[first=one]-method-post.json',
      '/test/[first]-method-post.json',
      '/test/[second=two]-method-post.json',
      '/test/[second]-method-post.json',
      '/test-method-post.json',
      '/test/index-method-post.json',
      '/[*]-method-post.json'
    ]);

    const xml = await request(events.app)
      .post('/__events')
      .send({ type: 'mock-locations', uri: '/feed.xml' });
    assert.deepEqual(xml.body.locations, ['/feed.xml', '/feed/index.xml']);
  });

  test('writes XML content with method, delay, and status filename parameters', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);
    const xml = '<root><message>Hello</message></root>';

    const response = await request(events.app)
      .post('/__events')
      .send({
        type: 'add-mock',
        uri: '/feed.xml',
        method: 'POST',
        location: '/feed-method-post.xml',
        status: 201,
        delay: 60000,
        content: xml
      });

    assert.equal(response.status, 200);
    assert.equal(
      fs.readFileSync(path.join(mockDir, 'feed-method-post-delay-60000-status-201.xml'), 'utf8'),
      xml
    );
  });

  test('uploads file bytes to the mock path resolved from the missed request', async t => {
    const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-events-'));
    t.after(() => fs.rmSync(mockDir, { recursive: true, force: true }));
    const events = createEvents(mockDir);
    const bytes = Buffer.from([0, 1, 2, 255]);

    const response = await request(events.app)
      .post('/__events/upload')
      .set('Content-Type', 'application/octet-stream')
      .set('X-Mock-Uri', encodeURIComponent('/assets/image.png?size=full'))
      .set('X-Mock-Method', 'POST')
      .send(bytes);

    assert.equal(response.status, 200);
    assert.deepEqual(
      fs.readFileSync(path.join(mockDir, 'assets/image/[size=full]-method-post.png')),
      bytes
    );
  });

  test('returns a JSON error for malformed JSON', async () => {
    const events = createEvents(os.tmpdir());
    const response = await request(events.app)
      .post('/__events')
      .set('Content-Type', 'application/json')
      .send('{"type":');

    assert.equal(response.status, 400);
    assert.deepEqual(response.body, { ok: false, error: 'Request body must be valid JSON' });
  });
});
