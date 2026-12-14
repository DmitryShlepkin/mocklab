const { test } = require('node:test');
const assert = require('node:assert/strict');
const MocklabServer = require('../../server');

test('accepts a 60-second delay from the filename', () => {
  const server = Object.create(MocklabServer.prototype);
  assert.deepEqual(server.parseFileMetadata('test-delay-60000.json'), {
    delay: 60000,
    status: 200
  });
});
