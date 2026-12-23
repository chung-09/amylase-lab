export const MODEL_VERSION = 'amylase-educational-v2-lowtemp';
export const PROTOCOL = Object.freeze({ timeMin: 5, pH: 7, enzyme: 1, starch: 1, readingTemp: 25 });
export const PARAMETERS = Object.freeze({ R: 8.314, EaReaction: 58000, AReaction: 3.5e9, EaDeactivation: 160000, ADeactivation: 1e26 });
// v2: 20℃ 미만에서 반응을 추가로 늦추는 보정. 8℃ 실험값(0점) 하나에 맞춘 가정이다.
export const LOW_TEMP = Object.freeze({ below: 20, extraEa: 50000 });
export const THRESHOLDS = Object.freeze([0.12, 0.30, 0.50, 0.70, 0.88]);
export const TIME_RANGE = Object.freeze({ min: 1, max: 10 });
export const COLORS = Object.freeze([
  { name: '진한 청람색', hex: '#1d2948', description: '녹말이 거의 분해되지 않음' },
  { name: '청자색', hex: '#3c4068', description: '녹말 분해가 매우 적음' },
  { name: '보라색', hex: '#695379', description: '녹말 분해가 적음' },
  { name: '적갈색', hex: '#855653', description: '녹말 분해가 어느 정도 진행됨' },
  { name: '갈색', hex: '#9a6b37', description: '녹말이 많이 분해됨' },
  { name: '황갈색', hex: '#cd963e', description: '청람색 반응이 거의 나타나지 않음' }
]);
export function validateTemperature(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 5 || value > 80) {
    throw new RangeError('온도는 5~80℃ 사이의 정수로 입력해주세요.');
  }
  return value;
}
export function lowTempFactor(temperature) {
  if (temperature >= LOW_TEMP.below) return 1;
  const k = temperature + 273.15, k0 = LOW_TEMP.below + 273.15;
  return Math.exp(-(LOW_TEMP.extraEa / PARAMETERS.R) * (1 / k - 1 / k0));
}
export function calculate(temperature, { timeMin = PROTOCOL.timeMin, lowTemp = true } = {}) {
  validateTemperature(temperature);
  const kelvin = temperature + 273.15;
  const p = PARAMETERS;
  const factor = lowTemp ? lowTempFactor(temperature) : 1;
  const kr = factor * p.AReaction * Math.exp(-p.EaReaction / (p.R * kelvin));
  const kd = p.ADeactivation * Math.exp(-p.EaDeactivation / (p.R * kelvin));
  const cumulative = kr * (-Math.expm1(-kd * timeMin)) / kd;
  const D = -Math.expm1(-cumulative);
  const score = THRESHOLDS.filter(threshold => D >= threshold).length;
  return { temperature, timeMin, lowTemp, factor, score, D, kr, kd, remainingActivity: Math.exp(-kd * timeMin), cumulative };
}
export function chartX(temperature, width = 700) { return 48 + ((temperature - 5) / 75) * (width - 70); }
export function chartY(score) { return 230 - (score / 5) * 194; }
