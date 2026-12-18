export function toggleFilter(selected, value, additive) {
  if (!additive) return [value];
  if (value === 'ALL') return ['ALL'];
  const next = selected.includes('ALL') ? [] : [...selected];
  const index = next.indexOf(value);
  if (index >= 0) next.splice(index, 1);
  else next.push(value);
  return next.length ? next : ['ALL'];
}

export function matchesStatusFilter(status, filter) {
  if (filter === 'ALL') return true;
  if (/^[1-5]XX$/.test(filter)) {
    return Math.floor(Number(status) / 100) === Number(filter.charAt(0));
  }
  return Number(status) === Number(filter);
}
