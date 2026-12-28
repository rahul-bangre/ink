export const INVERT = 0.9;

const HUE_FLIP = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856],
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function drawnAs(shown: string): string {
  const target = [1, 3, 5].map((at) => parseInt(shown.slice(at, at + 2), 16) / 255);
  const flipped = HUE_FLIP.map((row) => row.reduce((sum, weight, i) => sum + weight * target[i], 0));
  const source = flipped.map((channel) => clamp((INVERT - channel) / (2 * INVERT - 1)));
  return "#" + source.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("");
}
