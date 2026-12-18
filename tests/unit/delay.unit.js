const { test } = require('node:test');
const assert = require('node:assert/strict');
const MocklabServer = require('../../server');

test('accepts a 60-second delay from the filename', () => {
  const server = Object.create(MocklabServer.prototype);
  assert.deepEqual(server.parseFileMetadata('test-delay-60000.json'), {
    delay: 60000,
    status: 200,
    hasFilenameDelay: true
  });
});

test('detects when a filename has no delay', () => {
  const server = Object.create(MocklabServer.prototype);
  assert.deepEqual(server.parseFileMetadata('test.json'), {
    delay: 0,
    status: 200,
    hasFilenameDelay: false
  });
});

test('uses global delay unless the mock filename has an explicit delay', () => {
  const server = Object.create(MocklabServer.prototype);
  server.config = { delay: 5 };

  assert.equal(server.getRequestDelay(), 5000);
  assert.equal(server.getRequestDelay({ delay: 0, hasFilenameDelay: true }), 0);
  assert.equal(server.getRequestDelay({ delay: 2000, hasFilenameDelay: true }), 2000);
  assert.equal(server.getRequestDelay({ delay: 0, hasFilenameDelay: false }), 5000);
});
