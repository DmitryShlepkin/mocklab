const fs = require('fs');
const path = require('path');

const defaultConfiguration = {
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
};

function validateConfiguration(configuration) {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    throw new Error('Configuration must be a JSON object');
  }

  const allowed = ['host', 'port', 'overlay', 'historyLimit', 'controlPanel', 'delay', 'skipDisplayFor', 'ui', 'https'];
  for (const key of Object.keys(configuration)) {
    if (!allowed.includes(key)) throw new Error(`Unknown configuration option: ${key}`);
  }

  const validated = { ...defaultConfiguration, ...configuration };
  if (typeof validated.host !== 'string' || !validated.host.trim()) {
    throw new Error('Configuration "host" must be a non-empty string');
  }
  if (!Number.isInteger(validated.port) || validated.port < 1 || validated.port > 65535) {
    throw new Error('Configuration "port" must be an integer from 1 to 65535');
  }
  if (!Number.isInteger(validated.historyLimit) || validated.historyLimit < 100 || validated.historyLimit > 1000) {
    throw new Error('Configuration "historyLimit" must be an integer from 100 to 1000');
  }
  if (validated.overlay !== undefined && validated.overlay !== null && typeof validated.overlay !== 'string') {
    throw new Error('Configuration "overlay" must be a string or null');
  }
  if (typeof validated.controlPanel !== 'boolean') {
    throw new Error('Configuration "controlPanel" must be a boolean');
  }
  if (!Number.isInteger(validated.delay) || validated.delay < 0 || validated.delay > 60) {
    throw new Error('Configuration "delay" must be an integer from 0 to 60');
  }
  if (!Array.isArray(validated.skipDisplayFor)
    || !validated.skipDisplayFor.every(value => typeof value === 'string')) {
    throw new Error('Configuration "skipDisplayFor" must be an array of strings');
  }
  validated.skipDisplayFor = [...validated.skipDisplayFor];
  if (!validated.ui || typeof validated.ui !== 'object' || Array.isArray(validated.ui)) {
    throw new Error('Configuration "ui" must be an object');
  }
  const allowedUi = ['methodFilters', 'statusCodeFilters'];
  for (const key of Object.keys(validated.ui)) {
    if (!allowedUi.includes(key)) throw new Error(`Unknown UI configuration option: ${key}`);
  }
  const ui = { ...defaultConfiguration.ui, ...validated.ui };
  if (!Array.isArray(ui.methodFilters)
    || !ui.methodFilters.every(value => typeof value === 'string' && value.trim())
    || !ui.methodFilters.includes('ALL')) {
    throw new Error('Configuration "ui.methodFilters" must be an array of non-empty strings containing "ALL"');
  }
  if (!Array.isArray(ui.statusCodeFilters)
    || !ui.statusCodeFilters.every(value =>
      value === 'ALL'
      || (typeof value === 'string' && /^[1-5]XX$/i.test(value))
      || (Number.isInteger(value) && value >= 100 && value <= 599))
    ) {
    throw new Error('Configuration "ui.statusCodeFilters" must contain HTTP status codes or NXX ranges');
  }
  validated.ui = {
    methodFilters: [...ui.methodFilters],
    statusCodeFilters: ui.statusCodeFilters.map(value =>
      typeof value === 'string' && value !== 'ALL' ? value.toUpperCase() : value)
  };
  if (validated.https !== undefined
    && (!validated.https || typeof validated.https !== 'object' || Array.isArray(validated.https)
      || (validated.https.key !== undefined && typeof validated.https.key !== 'string')
      || (validated.https.cert !== undefined && typeof validated.https.cert !== 'string'))) {
    throw new Error('Configuration "https" must contain string "key" and "cert" paths');
  }

  return validated;
}

function resolveConfigurationPath(cwd, configurationPath) {
  return path.resolve(cwd, configurationPath || 'config.json');
}

function loadConfiguration(cwd, configurationPath, required = false) {
  const filePath = resolveConfigurationPath(cwd, configurationPath);
  let fileConfiguration = {};

  if (fs.existsSync(filePath)) {
    try {
      fileConfiguration = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
      throw new Error(`Failed to load configuration from ${filePath}: ${error.message}`);
    }
    if (!fileConfiguration || typeof fileConfiguration !== 'object' || Array.isArray(fileConfiguration)) {
      throw new Error(`Failed to load configuration from ${filePath}: configuration must be a JSON object`);
    }
  } else if (required) {
    throw new Error(`Configuration file does not exist: ${filePath}`);
  }

  return {
    path: filePath,
    fileConfiguration,
    configuration: validateConfiguration(fileConfiguration)
  };
}

function getPersistedConfiguration(configuration) {
  return Object.fromEntries(Object.entries(configuration).filter(([key, value]) =>
    !Object.prototype.hasOwnProperty.call(defaultConfiguration, key)
    || JSON.stringify(value) !== JSON.stringify(defaultConfiguration[key])
  ));
}

function saveConfiguration(filePath, configuration) {
  const validated = validateConfiguration(configuration);
  const persistedConfiguration = getPersistedConfiguration(configuration);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(persistedConfiguration, null, 2) + '\n');
  return validated;
}

function getHttpsOptions(configuration, cwd) {
  if (!configuration.https) return null;
  if (!configuration.https.key || !configuration.https.cert) return null;
  try {
    return {
      key: fs.readFileSync(path.resolve(cwd, configuration.https.key)),
      cert: fs.readFileSync(path.resolve(cwd, configuration.https.cert))
    };
  } catch (error) {
    console.warn(`Failed to read HTTPS key/cert: ${error.message}. Falling back to HTTP.`);
    return null;
  }
}

module.exports = {
  defaultConfiguration,
  validateConfiguration,
  getPersistedConfiguration,
  resolveConfigurationPath,
  loadConfiguration,
  saveConfiguration,
  getHttpsOptions
};
