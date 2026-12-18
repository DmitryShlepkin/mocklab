const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MocklabServer = require('../../server');
const {
  loadConfiguration,
  saveConfiguration,
  validateConfiguration,
  getPersistedConfiguration
} = require('../../server/app/configuration');
const { parseCliArgs } = require('../../server/app/cliargs');

describe('configuration', () => {
  test('loads and saves validated configuration from a custom path', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const configPath = path.join(directory, 'nested', 'config.json');

    saveConfiguration(configPath, {
      historyLimit: 250,
      delay: 5,
      skipDisplayFor: ['/health'],
      ui: {
        methodFilters: ['ALL', 'GET', 'POST'],
        statusCodeFilters: ['ALL', '2xx', 418, '5XX']
      }
    });
    const loaded = loadConfiguration(directory, './nested/config.json', true);

    assert.equal(loaded.path, configPath);
    assert.equal(loaded.configuration.historyLimit, 250);
    assert.equal(loaded.configuration.delay, 5);
    assert.deepEqual(loaded.configuration.skipDisplayFor, ['/health']);
    assert.deepEqual(loaded.configuration.ui, {
      methodFilters: ['ALL', 'GET', 'POST'],
      statusCodeFilters: ['ALL', '2XX', 418, '5XX']
    });
    assert.throws(() => saveConfiguration(configPath, { historyLimit: 99 }), /100 to 1000/);
  });

  test('requires an explicitly selected config file and validates its shape', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

    assert.throws(() => loadConfiguration(directory, './missing.json', true), /does not exist/);
    assert.throws(() => validateConfiguration({ skipDisplayFor: 'not-an-array' }), /array of strings/);
    assert.throws(() => validateConfiguration({ delay: 61 }), /0 to 60/);
    assert.throws(() => validateConfiguration({
      ui: { methodFilters: ['GET'], statusCodeFilters: ['ALL', 200] }
    }), /containing "ALL"/);
    assert.throws(() => validateConfiguration({
      ui: { methodFilters: ['ALL'], statusCodeFilters: ['ALL', 99] }
    }), /HTTP status codes/);
  });

  test('omits default values when saving configuration', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const configPath = path.join(directory, 'config.json');

    saveConfiguration(configPath, {
      host: 'localhost',
      port: 3232,
      historyLimit: 200,
      controlPanel: true,
      delay: 0,
      skipDisplayFor: [],
      ui: {
        methodFilters: ['ALL', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        statusCodeFilters: ['ALL', '2XX', 400, 401, 404, '5XX']
      }
    });

    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), {});
    assert.deepEqual(getPersistedConfiguration({ delay: 0, historyLimit: 250 }), {
      historyLimit: 250
    });
  });

  test('parses config paths and gives explicit config values precedence over CLI values', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const configPath = path.join(directory, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ port: 4321 }));

    assert.deepEqual(parseCliArgs(['--config', configPath, '--port=4322']), {
      configPath,
      values: { port: 4322 }
    });
    assert.deepEqual(parseCliArgs(['--delay=5']).values, { delay: 5 });

    const server = new MocklabServer({ argv: [`--config=${configPath}`, '--port=4322'] });
    assert.equal(server.config.port, 4321);
  });
});
