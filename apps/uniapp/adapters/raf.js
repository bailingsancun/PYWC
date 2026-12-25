/**
 * 实现功能：小程序动画时钟
 * 小程序逻辑层没有全局 requestAnimationFrame / performance，
 * 用 setTimeout(16ms) + Date.now() 等价实现；组件直接 import 使用，不依赖全局垫片。
 */
let seq = 0;
const timers = new Map();

export const raf = (callback) => {
  const id = ++seq;
  const timer = setTimeout(() => {
    timers.delete(id);
    callback(Date.now());
  }, 16);
  timers.set(id, timer);
  return id;
};

export const caf = (id) => {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
};

export const now = () => Date.now();
