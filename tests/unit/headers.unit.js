const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { getResponseHeaders, isHeadersFile } = require('../../server/app/headers');

const withMockFiles = (files, callback) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mocklab-headers-'));
  try {
    for (const [file, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(directory, file), content);
    }
    callback(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

describe('response headers', () => {
  test('identifies .headers.json sidecars', () => {
    assert.equal(isHeadersFile('profile.headers.json'), true);
    assert.equal(isHeadersFile('profile-status-500-method-post.headers.json'), true);
    assert.equal(isHeadersFile('profile.json'), false);
  });

  test('merges matching sidecars from least to most specific', () => {
    withMockFiles({
      'profile-method-post-status-201.json': '{}',
      'profile.headers.json': '{"X-Shared":"general","X-General":"yes"}',
      'profile-method-post.headers.json': '{"X-Shared":"method","X-Method":"yes"}',
      'profile-status-201.headers.json': '{"X-Status":"yes"}',
      'profile-method-post-status-201.headers.json': '{"X-Shared":"exact","X-Exact":"yes"}',
      'profile-method-post-status-202.headers.json': '{"X-Wrong":"ignored"}'
    }, directory => {
      assert.deepEqual(
        getResponseHeaders(path.join(directory, 'profile-method-post-status-201.json'), 'application/json'),
        {
          'content-type': 'application/json',
          'X-Shared': 'exact',
          'X-General': 'yes',
          'X-Method': 'yes',
          'X-Status': 'yes',
          'X-Exact': 'yes'
        }
      );
    });
  });

  test('does not apply sidecars that specify method or status absent from the mock', () => {
    withMockFiles({
      'profile.json': '{}',
      'profile-method-get.headers.json': '{"X-Method":"ignored"}',
      'profile-status-200.headers.json': '{"X-Status":"ignored"}'
    }, directory => {
      assert.deepEqual(
        getResponseHeaders(path.join(directory, 'profile.json'), 'application/json'),
        { 'content-type': 'application/json' }
      );
    });
  });

  test('matches sequence-specific sidecars and applies them over general sidecars', () => {
    withMockFiles({
      'profile-method-post-status-500-sequence-1.json': '{}',
      'profile-method-post-status-500.headers.json': '{"Test":"2"}',
      'profile-method-post-status-500-sequence-1.headers.json': '{"Test":"1"}',
      'profile-method-post-status-500-sequence-2.headers.json': '{"Test":"3"}'
    }, directory => {
      assert.deepEqual(
        getResponseHeaders(
          path.join(directory, 'profile-method-post-status-500-sequence-1.json'),
          'application/json'
        ),
        { 'content-type': 'application/json', Test: '1' }
      );
    });
  });

  test('rejects invalid sidecar JSON shape', () => {
    withMockFiles({
      'profile.json': '{}',
      'profile.headers.json': '[]'
    }, directory => {
      assert.throws(
        () => getResponseHeaders(path.join(directory, 'profile.json'), 'application/json'),
        /Headers file must contain a JSON object/
      );
    });
  });
});
