// Bound the color and depth buffers separately from character texture budgets.
export const MOBILE_PIXEL_BUDGET = 1_560_000;
export const MOBILE_RECOVERY_PIXEL_BUDGET = 1_020_000;
const DESKTOP_PIXEL_BUDGET = 2_600_000;
const PHONE_RATIOS = {low: 1.25, balanced: 1.75, high: 2};
const DESKTOP_RATIOS = {low: 1, balanced: 1.25, high: 1.7};

export function renderPixelRatio({mobile = false, compatibility = false, quality = 'balanced', deviceRatio = 1, width = 0, height = 0, adaptiveScale = 1}) {
  const ratio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const target = (mobile ? PHONE_RATIOS : DESKTOP_RATIOS)[quality] ?? 1.25;
  const pixelBudget = mobile ? (compatibility ? MOBILE_RECOVERY_PIXEL_BUDGET : MOBILE_PIXEL_BUDGET) : DESKTOP_PIXEL_BUDGET;
  const budget = width > 0 && height > 0 ? Math.sqrt(pixelBudget / (width * height)) : Infinity;
  const recoveryTarget = compatibility ? (mobile ? 1.5 : 1) : Infinity;
  return Math.min(ratio, target, budget, recoveryTarget)*adaptiveScale;
}

export function adaptRenderScale(state,delta){
  const seconds=Math.min(delta,.1);
  state.elapsed+=seconds;
  state.frames++;
  if(state.elapsed<1.4)return false;
  const fps=state.frames/state.elapsed;
  state.elapsed=0;
  state.frames=0;
  const prior=state.scale;
  if(fps<28){
    state.scale=Math.max(.68,prior*.86);
    state.fastWindows=0;
  }else if(fps>47&&++state.fastWindows>=5){
    state.scale=Math.min(1,prior+.08);
    state.fastWindows=0;
  }else if(fps<=47)state.fastWindows=0;
  return state.scale!==prior;
}
