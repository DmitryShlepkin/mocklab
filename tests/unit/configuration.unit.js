const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MocklabServer = require('../../server');
const { loadConfiguration, saveConfiguration, validateConfiguration } = require('../../server/app/configuration');
const { parseCliArgs } = require('../../server/app/cliargs');

describe('configuration', () => {
  test('loads and saves validated configuration from a custom path', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const configPath = path.join(directory, 'nested', 'config.json');

    saveConfiguration(configPath, { historyLimit: 250, skipDisplayFor: ['/health'] });
    const loaded = loadConfiguration(directory, './nested/config.json', true);

    assert.equal(loaded.path, configPath);
    assert.equal(loaded.configuration.historyLimit, 250);
    assert.deepEqual(loaded.configuration.skipDisplayFor, ['/health']);
    assert.throws(() => saveConfiguration(configPath, { historyLimit: 99 }), /100 to 1000/);
  });

  test('requires an explicitly selected config file and validates its shape', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-config-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

    assert.throws(() => loadConfiguration(directory, './missing.json', true), /does not exist/);
    assert.throws(() => validateConfiguration({ skipDisplayFor: 'not-an-array' }), /array of strings/);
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

    const server = new MocklabServer({ argv: [`--config=${configPath}`, '--port=4322'] });
    assert.equal(server.config.port, 4321);
  });
});
