export const tuning = {
  hyzerSensitivity: 1.44,
  noseSensitivity: 0.56,
  putterCap: 148.75,
  midCap: 178.5,
  fairwayCap: 223.125,
  distanceCap: 252.875,
  highSpeedCap: 267.75,
  puttCap: 75,
  discScale: 1.89,
  zoom: 1,
  tapping: false,
  tapWindowMs: 280,
  debugOverlay: false,
}

export function capForClass(kind: 'putter' | 'mid' | 'fairway' | 'distance' | 'high'): number {
  if (kind === 'putter') return tuning.putterCap
  if (kind === 'mid') return tuning.midCap
  if (kind === 'fairway') return tuning.fairwayCap
  if (kind === 'high') return tuning.highSpeedCap
  return tuning.distanceCap
}
