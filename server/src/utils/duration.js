export function durationToMilliseconds(duration) {
  const match = /^([1-9]\d*)(ms|s|m|h|d)$/.exec(duration);
  if (!match) throw new Error('Unsupported duration format');

  const amount = Number(match[1]);
  const units = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return amount * units[match[2]];
}
