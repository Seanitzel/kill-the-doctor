// Bound the color and depth buffers separately from character texture budgets.
export const MOBILE_PIXEL_BUDGET = 1_560_000;
export const MOBILE_RECOVERY_PIXEL_BUDGET = 1_020_000;
const PHONE_RATIOS = {low: 1.25, balanced: 1.75, high: 2};
const DESKTOP_RATIOS = {low: 1, balanced: 1.25, high: 1.7};

export function renderPixelRatio({mobile = false, compatibility = false, quality = 'balanced', deviceRatio = 1, width = 0, height = 0}) {
  const ratio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const target = (mobile ? PHONE_RATIOS : DESKTOP_RATIOS)[quality] ?? 1.25;
  const pixelBudget = compatibility ? MOBILE_RECOVERY_PIXEL_BUDGET : MOBILE_PIXEL_BUDGET;
  const budget = mobile && width > 0 && height > 0 ? Math.sqrt(pixelBudget / (width * height)) : Infinity;
  const recoveryTarget = compatibility ? (mobile ? 1.5 : 1) : Infinity;
  return Math.min(ratio, target, budget, recoveryTarget);
}
