export function formatFrequency(freq: number): string {
  return freq > 0 ? `+${freq}` : freq < 0 ? `−${Math.abs(freq)}` : '0';
}

export function formatAmplitude(amp: number): string {
  if (amp === 0)
    return '0';
  if (amp < 1e-3)
    return amp.toExponential(1);
  return amp.toPrecision(3);
}
