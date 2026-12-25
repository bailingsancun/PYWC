/**
 * 实现功能：全局轻提示（替代 uni.showToast）
 * 职责：极简响应式 toast 状态，任意模块可调用 showToast('文案')。
 */
import { reactive } from 'vue';

export const toastState = reactive({
  message: '',
  visible: false,
});

let timer = null;

export const showToast = (message, duration = 2000) => {
  if (!message) return;
  toastState.message = String(message);
  toastState.visible = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    toastState.visible = false;
    timer = null;
  }, duration);
};

/** 复制链接等场景用（小程序用 uni.setClipboardData，浏览器用 navigator.clipboard） */
export const copyText = async (text) => {
  const value = String(text ?? '');
  try {
    if (typeof uni !== 'undefined' && typeof uni.setClipboardData === 'function') {
      await new Promise((resolve, reject) => {
        uni.setClipboardData({
          data: value,
          success: resolve,
          fail: reject,
        });
      });
      showToast('已复制');
      return true;
    }
    await navigator.clipboard.writeText(value);
    showToast('已复制');
    return true;
  } catch {
    showToast('复制失败，请手动复制');
    return false;
  }
};
