const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { fileName } = require('./fileName');

function isPayloadFile(file) {
  return /\.payload-\d+\.json$/i.test(file);
}

function matchesRequestPayload(mockFilePath, requestPayload) {
  const mockFileName = path.basename(mockFilePath);
  const parsed = fileName(mockFileName, { defaultMethodAndStatus: false });
  if (parsed.match === undefined) return false;

  const extension = path.extname(mockFileName);
  const mockName = mockFileName.slice(0, -extension.length);
  const payloadName = mockName.replace(new RegExp('-match-' + parsed.match + '(?=-|$)'), '');
  const payloadFilePath = path.join(
    path.dirname(mockFilePath),
    payloadName + '.payload-' + parsed.match + '.json'
  );
  if (!fs.existsSync(payloadFilePath)) return false;

  const expectedPayload = JSON.parse(fs.readFileSync(payloadFilePath, 'utf8'));
  return isDeepStrictEqual(requestPayload, expectedPayload);
}

module.exports = {
  isPayloadFile,
  matchesRequestPayload
};
