export function nextCraftStep(currentStep: number, deltaY: number, stepCount: number) {
  if (deltaY === 0 || stepCount <= 1) return currentStep
  return Math.min(stepCount - 1, Math.max(0, currentStep + Math.sign(deltaY)))
}
