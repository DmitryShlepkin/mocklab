const supportedOptions = ['host', 'port', 'overlay', 'historyLimit', 'controlPanel', 'delay'];

function parseCliArgs(args) {
  const result = { configPath: null, values: {} };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('--')) continue;
    const separator = arg.indexOf('=');
    const key = separator === -1 ? arg.slice(2) : arg.slice(2, separator);
    let value = separator === -1 ? undefined : arg.slice(separator + 1);

    if (key === 'config') {
      if (value === undefined) value = args[++i];
      if (!value || value.startsWith('--')) throw new Error('CLI option "--config" requires a file path');
      result.configPath = value;
      continue;
    }
    if (!supportedOptions.includes(key) || value === undefined) continue;

    if (key === 'port' || key === 'historyLimit' || key === 'delay') {
      const number = Number(value);
      if (Number.isInteger(number)) result.values[key] = number;
    } else if (key === 'controlPanel') {
      result.values[key] = value !== 'false';
    } else {
      result.values[key] = value;
    }
  }

  return result;
}

module.exports = { parseCliArgs };
