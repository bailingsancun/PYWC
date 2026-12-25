/**
 * 实现功能：页面间「影人推移」微转场（小程序版）
 * 职责：保持与 V2 Web 相同的导出签名（playPageSlide / playPageSlideBack），
 *       但小程序没有 DOM / MutationObserver / classList，所以内部直接完成导航，
 *       转场交给 uni 的原生页面切换动画（更快、更稳，不闪白）。
 * 与 V2 Web 的差异：去掉 90ms 推出 + 130ms 推入的 DOM 动画。
 */

let busy = false;

/**
 * 播放一次页面推移并完成导航。
 * @param {'forward'|'back'} direction forward=进入子页，back=返回上一级
 * @param {() => any} navigate 通常就是 router.push / router.back
 */
export async function playPageSlide(direction, navigate) {
  if (busy) {
    if (typeof navigate === 'function') await navigate();
    return;
  }
  busy = true;
  try {
    if (typeof navigate === 'function') {
      const result = navigate();
      if (result && typeof result.then === 'function') await result;
    }
  } catch (error) {
    // 导航失败（例如目标页不存在）时不阻塞后续交互
    console.warn('[pageSlide] navigate failed:', error?.message || error);
  } finally {
    busy = false;
  }
}

/** 返回上一级的语义糖（V2 里是 direction='back' 的别名） */
export const playPageSlideBack = (navigate) => playPageSlide('back', navigate);

export default { playPageSlide, playPageSlideBack };
