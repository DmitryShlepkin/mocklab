const fs = require('fs');
const path = require('path');
const { fileName } = require('./fileName');

const HEADER_SUFFIX = '.headers.json';

function parseHeaderFileName(file) {
  if (!file.endsWith(HEADER_SUFFIX)) return null;
  const mockFile = file.slice(0, -HEADER_SUFFIX.length) + '.json';
  return fileName(mockFile, { defaultMethodAndStatus: false });
}

function isHeadersFile(file) {
  return parseHeaderFileName(path.basename(file)) !== null;
}

function getMatchingHeaderFiles(mockFilePath) {
  const directory = path.dirname(mockFilePath);
  const mockMetadata = fileName(path.basename(mockFilePath), { defaultMethodAndStatus: false });

  return fs.readdirSync(directory)
    .filter(file => !file.startsWith('_'))
    .map(file => ({
      file,
      metadata: parseHeaderFileName(file)
    }))
    .filter(({ metadata }) => {
      if (!metadata || metadata.name !== mockMetadata.name) return false;
      if (
        Object.prototype.hasOwnProperty.call(metadata, 'method')
        && metadata.method !== mockMetadata.method
      ) return false;
      if (metadata.status !== undefined && metadata.status !== mockMetadata.status) return false;
      if (metadata.sequence !== undefined && metadata.sequence !== mockMetadata.sequence) return false;
      return true;
    })
    .sort((a, b) => {
      const aSpecificity = Number(Object.prototype.hasOwnProperty.call(a.metadata, 'method'))
        + Number(a.metadata.status !== undefined)
        + Number(a.metadata.sequence !== undefined);
      const bSpecificity = Number(Object.prototype.hasOwnProperty.call(b.metadata, 'method'))
        + Number(b.metadata.status !== undefined)
        + Number(b.metadata.sequence !== undefined);
      return aSpecificity - bSpecificity || a.file.localeCompare(b.file);
    })
    .map(({ file }) => path.join(directory, file));
}

function validateHeaderValue(name, value, filePath) {
  if (
    typeof value !== 'string'
    && typeof value !== 'number'
    && !(Array.isArray(value) && value.every(item => typeof item === 'string' || typeof item === 'number'))
  ) {
    throw new Error('Invalid value for response header "' + name + '" in ' + filePath);
  }
  return Array.isArray(value) ? value.map(String) : String(value);
}

function mergeHeaders(defaultHeaders, customHeaders) {
  const headers = {};
  for (const [name, value] of Object.entries({ ...defaultHeaders, ...customHeaders })) {
    const previousName = Object.keys(headers).find(key => key.toLowerCase() === name.toLowerCase());
    if (previousName) delete headers[previousName];
    headers[name] = value;
  }
  return headers;
}

function readResponseHeaders(mockFilePath) {
  let headers = {};
  for (const headerFile of getMatchingHeaderFiles(mockFilePath)) {
    const parsed = JSON.parse(fs.readFileSync(headerFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Headers file must contain a JSON object: ' + headerFile);
    }

    const validated = {};
    for (const [name, value] of Object.entries(parsed)) {
      validated[name] = validateHeaderValue(name, value, headerFile);
    }
    headers = mergeHeaders(headers, validated);
  }
  return headers;
}

function getResponseHeaders(mockFilePath, mimeType) {
  return mergeHeaders({ 'content-type': mimeType }, readResponseHeaders(mockFilePath));
}

module.exports = {
  getResponseHeaders,
  isHeadersFile
};
