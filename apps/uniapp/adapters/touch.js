/**
 * 实现功能：指针/触摸适配（小程序只有 touch 系列事件）
 * 职责：
 *   1) toPointer(e)：把 touch 事件规整成 pointer 形状（clientX/clientY/target）
 *   2) 模板里把 @pointerdown/@pointermove/@pointerup/@pointercancel
 *      换成 @touchstart/@touchmove/@touchend/@touchcancel，handler 首行调用 toPointer
 *   3) trackPointer(el, handlers)：给需要持续拖拽的组件用，自动挂接 touch 生命周期
 */

/** 规整触摸事件为 pointer 形状 */
export const toPointer = (event = {}) => {
  const list = event.touches && event.touches.length
    ? event.touches
    : (event.changedTouches || []);
  const point = list[0] || {};
  return {
    clientX: Number(point.clientX ?? point.x ?? 0),
    clientY: Number(point.clientY ?? point.y ?? 0),
    pageX: Number(point.pageX ?? point.x ?? 0),
    pageY: Number(point.pageY ?? point.y ?? 0),
    pointerId: point.identifier ?? 0,
    target: event.currentTarget || event.target || null,
    currentTarget: event.currentTarget || null,
    originalEvent: event,
  };
};

/** 阻止默认行为 + 冒泡（等价 pointer 事件的 preventDefault/stopPropagation） */
export const stopEvent = (event = {}) => {
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  if (typeof event.preventDefault === 'function') event.preventDefault();
};

/**
 * 给组件挂一套拖拽监听。
 * @param {object} handlers { down, move, up, cancel }，入参均为 toPointer 后的对象
 * @returns {object} { start(e), move(e), end(e), cancel(e) } 直接绑到模板
 */
export const trackPointer = (handlers = {}) => ({
  start(event) {
    handlers.down?.(toPointer(event), event);
  },
  move(event) {
    handlers.move?.(toPointer(event), event);
  },
  end(event) {
    handlers.up?.(toPointer(event), event);
  },
  cancel(event) {
    (handlers.cancel || handlers.up)?.(toPointer(event), event);
  },
});
