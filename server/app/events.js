const express = require('express');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const { pipeline } = require('stream');
const { extractExtension, removeExtension } = require('./fileTypeHelpers');
const {
  saveConfiguration,
  validateConfiguration,
  getPersistedConfiguration
} = require('./configuration');

class Events {
  constructor(mocklabInstance) {
    this.app = express();
    this.mocklab = mocklabInstance;
    this.port = (parseInt(mocklabInstance.config.port, 10) || 3232) + 1;
    this.host = mocklabInstance.config.host || 'localhost';
    this.eventClients = [];
    this.setupMiddleware();
    this.setupRoutes();
  }

  setupMiddleware() {
    this.app.use(express.json());
    this.app.use((err, req, res, next) => {
      if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ ok: false, error: 'Request body must be valid JSON' });
      }
      return next(err);
    });
    this.app.use(express.static(path.join(__dirname, '../../ui')));
  }

  getAvailableOverlays() {
    const overlaysDir = this.mocklab.overlayBaseDir;
    try {
      if (!fs.existsSync(overlaysDir)) return [];
      return fs.readdirSync(overlaysDir).filter(entry =>
        fs.statSync(path.join(overlaysDir, entry)).isDirectory()
      );
    } catch (err) {
      return [];
    }
  }

  computeMockFilePath(uri, method) {
    return (this.getMockFileLocations(uri, method)[0] || '').replace(/^[/\\]+/, '');
  }

  getMockFileLocations(uri, method) {
    method = (method || 'GET').toString().toUpperCase();
    const queryIndex = uri.indexOf('?');
    const rawPath = queryIndex >= 0 ? uri.slice(0, queryIndex) : uri;
    const queryString = queryIndex >= 0 ? uri.slice(queryIndex + 1) : '';
    let requestPath = rawPath === '/' || rawPath === '' ? '/index' : rawPath;
    if (!requestPath.startsWith('/')) requestPath = '/' + requestPath;

    const extension = extractExtension(requestPath) || 'json';
    const requestBase = removeExtension(requestPath).replace(/^[/\\]+|[/\\]+$/g, '');
    const methodSuffix = method !== 'GET' ? '-method-' + method.toLowerCase() : '';
    const mockRoot = path.resolve(this.mocklab.mockDir);
    const locations = [];
    const addLocation = relativePath => {
      const target = path.resolve(mockRoot, relativePath);
      if (target === mockRoot || !target.startsWith(mockRoot + path.sep)) return;
      const location = '/' + path.relative(mockRoot, target).split(path.sep).join('/');
      if (!locations.includes(location)) locations.push(location);
    };

    for (const pair of queryString.split('&').filter(Boolean)) {
      const equals = pair.indexOf('=');
      const name = equals >= 0 ? pair.slice(0, equals) : pair;
      const value = equals >= 0 ? pair.slice(equals + 1) : '';
      if (!name) continue;
      if (value) addLocation(path.join(requestBase, `[${name}=${value}]${methodSuffix}.${extension}`));
      addLocation(path.join(requestBase, `[${name}]${methodSuffix}.${extension}`));
    }

    addLocation(requestBase + methodSuffix + '.' + extension);
    addLocation(path.join(requestBase, `index${methodSuffix}.${extension}`));
    if (extension.toLowerCase() === 'json') {
      const parent = path.dirname(requestBase);
      addLocation(path.join(parent === '.' ? '' : parent, `[*]${methodSuffix}.${extension}`));
    }

    return locations;
  }

  resolveMockTarget(location) {
    if (typeof location !== 'string' || !location.startsWith('/')) return null;
    const mockRoot = path.resolve(this.mocklab.mockDir);
    const target = path.resolve(mockRoot, location.slice(1));
    if (target === mockRoot || !target.startsWith(mockRoot + path.sep)) return null;
    return target;
  }

  mockFileExists(uri, method) {
    try {
      const relativePath = this.computeMockFilePath(uri, method);
      const root = path.resolve(this.mocklab.mockDir);
      const target = path.resolve(root, relativePath);
      if (target !== root && !target.startsWith(root + path.sep)) return false;
      return fs.existsSync(target);
    } catch (err) {
      return false;
    }
  }

  serializeHistory() {
    return (global.mocklabRequestHistory || []).map(entry =>
      entry.filePath ? entry : { ...entry, mockExists: this.mockFileExists(entry.uri, entry.method) }
    );
  }

  statePayload() {
    return {
      history: this.serializeHistory(),
      overlay: global.mocklabOverlay || null,
      overlays: this.getAvailableOverlays()
    };
  }

  sendEvent(client, message) {
    client.write('data: ' + JSON.stringify(message) + '\n\n');
  }

  broadcast() {
    const message = { type: 'state', ...this.statePayload() };
    for (const client of this.eventClients) {
      try {
        this.sendEvent(client, message);
      } catch (err) {
        // A disconnected client will be removed when its request closes.
      }
    }
  }

  broadcastReload() {
    for (const client of this.eventClients) {
      try {
        this.sendEvent(client, { type: 'reload' });
      } catch (err) {
        // A disconnected client will be removed when its request closes.
      }
    }
  }

  patchGlobals() {
    const makeProxy = array => new Proxy(array, {
      set: (target, property, value) => {
        target[property] = value;
        if (property === 'length' || !Number.isNaN(Number(property))) this.broadcast();
        return true;
      }
    });

    let overlay = global.mocklabOverlay;
    Object.defineProperty(global, 'mocklabOverlay', {
      get: () => overlay,
      set: value => {
        overlay = value;
        this.broadcast();
      },
      configurable: true
    });

    let history = makeProxy(global.mocklabRequestHistory || []);
    Object.defineProperty(global, 'mocklabRequestHistory', {
      get: () => history,
      set: value => {
        history = makeProxy(Array.isArray(value) ? value : []);
        this.broadcast();
      },
      configurable: true
    });
  }

  setupRoutes() {
    this.app.get('/__events', (req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
      this.eventClients.push(res);
      this.sendEvent(res, { type: 'snapshot', ...this.statePayload() });
      req.on('close', () => {
        const index = this.eventClients.indexOf(res);
        if (index >= 0) this.eventClients.splice(index, 1);
      });
    });

    this.app.post('/__events/upload', (req, res) => this.uploadFile(req, res));

    this.app.post('/__events', (req, res) => {
      const message = req.body;
      if (!message || typeof message.type !== 'string') {
        return res.status(400).json({ ok: false, error: 'Message type is required' });
      }

      if (message.type === 'set-overlay') {
        if (message.overlay !== null && message.overlay !== undefined && typeof message.overlay !== 'string') {
          return res.status(400).json({ ok: false, error: 'Overlay must be a string or null' });
        }
        global.mocklabOverlay = message.overlay && message.overlay.trim() ? message.overlay.trim() : null;
        if (global.mocklabOverlay) {
          this.mocklab.resetSequenceStateForOverlay(global.mocklabOverlay);
        }
        return res.json({ ok: true });
      }

      if (message.type === 'clear-history') {
        global.mocklabRequestHistory = [];
        return res.json({ ok: true });
      }

      if (message.type === 'get-config') {
        return res.json({
          ok: true,
          configuration: {
            historyLimit: this.mocklab.config.historyLimit,
            delay: this.mocklab.config.delay,
            skipDisplayFor: this.mocklab.config.skipDisplayFor,
            ui: this.mocklab.config.ui
          }
        });
      }

      if (message.type === 'save-config') {
        return this.saveConfig(message.configuration, res);
      }

      if (message.type === 'mock-locations') {
        if (!message.uri || typeof message.uri !== 'string') {
          return res.status(400).json({ ok: false, error: 'Missing request URI' });
        }
        return res.json({
          ok: true,
          locations: this.getMockFileLocations(message.uri, message.method)
        });
      }

      if (message.type === 'add-mock') {
        return this.addMock(message, res);
      }

      return res.status(400).json({ ok: false, error: 'Unknown message type: ' + message.type });
    });

    this.app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, '../../ui/index.html'));
    });
  }

  saveConfig(configuration, res) {
    if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)
      || Object.keys(configuration).some(key => !['historyLimit', 'delay', 'skipDisplayFor', 'ui'].includes(key))) {
      return res.status(400).json({ ok: false, error: 'Configuration must contain only supported settings' });
    }

    let updatedConfiguration;
    let fileConfiguration;
    try {
      updatedConfiguration = validateConfiguration({ ...this.mocklab.config, ...configuration });
      fileConfiguration = { ...this.mocklab.fileConfiguration, ...configuration };
      validateConfiguration(fileConfiguration);
    } catch (error) {
      return res.status(400).json({ ok: false, error: error.message });
    }

    try {
      saveConfiguration(this.mocklab.configurationPath, fileConfiguration);
    } catch (error) {
      return res.status(500).json({ ok: false, error: 'Failed to save configuration: ' + error.message });
    }

    this.mocklab.config = updatedConfiguration;
    this.mocklab.fileConfiguration = getPersistedConfiguration(fileConfiguration);
    if (global.mocklabRequestHistory.length > updatedConfiguration.historyLimit) {
      global.mocklabRequestHistory = global.mocklabRequestHistory.slice(0, updatedConfiguration.historyLimit);
    }
    return res.json({
      ok: true,
      configuration: {
        historyLimit: updatedConfiguration.historyLimit,
        delay: updatedConfiguration.delay,
        skipDisplayFor: updatedConfiguration.skipDisplayFor,
        ui: updatedConfiguration.ui
      }
    });
  }

  addMock(message, res) {
    const { uri, method, content } = message;
    if (!uri || typeof uri !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing request URI' });
    }
    if (content === undefined) {
      return res.status(400).json({ ok: false, error: 'Missing mock content' });
    }
    const locations = this.getMockFileLocations(uri, method);
    const location = message.location || locations[0];
    const status = message.status === undefined ? 200 : message.status;
    const delay = message.delay === undefined ? 0 : message.delay;
    if (!Number.isInteger(status) || status < 100 || status > 599) {
      return res.status(400).json({ ok: false, error: 'HTTP status must be an integer from 100 to 599' });
    }
    if (!Number.isInteger(delay) || delay < 0 || delay > 60000) {
      return res.status(400).json({ ok: false, error: 'Delay must be an integer from 0 to 60000 milliseconds' });
    }
    if (!locations.includes(location)) {
      return res.status(400).json({ ok: false, error: 'Invalid mock file location' });
    }

    const extension = path.extname(location);
    const delaySuffix = delay > 0 ? `-delay-${delay}` : '';
    const statusSuffix = status === 200 ? '' : `-status-${status}`;
    const targetLocation = location.slice(0, -extension.length) + delaySuffix + statusSuffix + extension;
    const target = this.resolveMockTarget(targetLocation);
    if (!target) {
      return res.status(400).json({ ok: false, error: 'Resolved path is outside the mocks folder' });
    }

    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const fileContent = extension.slice(1).toLowerCase() === 'json'
        ? JSON.stringify(content, null, 2) + '\n'
        : String(content);
      fs.writeFileSync(target, fileContent);
    } catch (err) {
      return res.status(500).json({ ok: false, error: 'Failed to write file: ' + err.message });
    }

    const displayPath = path.relative(process.cwd(), target);
    console.log('Mock created: ' + displayPath);
    this.broadcast();
    return res.json({ ok: true, path: displayPath });
  }

  uploadFile(req, res) {
    let uri;
    try {
      uri = decodeURIComponent(req.get('x-mock-uri') || '');
    } catch (err) {
      return res.status(400).json({ ok: false, error: 'Invalid request URI encoding' });
    }
    const method = req.get('x-mock-method') || 'GET';
    if (!uri) {
      return res.status(400).json({ ok: false, error: 'Missing request URI' });
    }
    const [location] = this.getMockFileLocations(uri, method);
    const target = location && this.resolveMockTarget(location);
    if (!target) {
      return res.status(400).json({ ok: false, error: 'Unable to resolve mock file location' });
    }

    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
    } catch (err) {
      return res.status(500).json({ ok: false, error: 'Failed to create mock directory: ' + err.message });
    }

    pipeline(req, fs.createWriteStream(target), error => {
      if (error) {
        if (!res.destroyed) {
          res.status(500).json({ ok: false, error: 'Failed to upload file: ' + error.message });
        }
        return;
      }

      const displayPath = path.relative(process.cwd(), target);
      console.log('Mock uploaded: ' + displayPath);
      this.broadcast();
      res.json({ ok: true, path: displayPath });
    });
  }

  start() {
    this.patchGlobals();
    const httpsOptions = this.mocklab.httpsOptions;
    const server = httpsOptions
      ? https.createServer(httpsOptions, this.app)
      : http.createServer(this.app);
    server.listen(this.port, this.host, () => {
      const protocol = httpsOptions ? 'https' : 'http';
      console.log(`Control panel and events endpoint running at ${protocol}://${this.host}:${this.port}`);
    });
    return server;
  }
}

module.exports = Events;
