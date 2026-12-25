/**
 * 实现功能：文件/媒体选择（替代 <input type=file> + URL.createObjectURL）
 * 职责：
 *   - pickImage()：从相册/相机选一张图，返回 { path, size, name }
 *   - imageToDataUrl()：把临时路径转成可长期使用的 dataURL（小程序临时路径刷新后失效）
 *   - readAsDataUrl()：FileReader 的等价实现
 */

/** 选图（相机 + 相册） */
export const pickImage = (options = {}) => new Promise((resolve, reject) => {
  uni.chooseMedia({
    count: 1,
    mediaType: options.mediaType || ['image'],
    sourceType: options.sourceType || ['album', 'camera'],
    sizeType: options.sizeType || ['compressed', 'original'],
    success: (res) => {
      const file = (res.tempFiles || [])[0];
      if (!file) {
        reject(new Error('未选择文件'));
        return;
      }
      resolve({
        path: file.tempFilePath,
        size: file.size || 0,
        name: (file.tempFilePath || '').split('/').pop() || 'image',
        width: file.width || 0,
        height: file.height || 0,
      });
    },
    fail: (error) => {
      const message = error?.errMsg || '';
      if (/cancel/i.test(message)) {
        reject(new Error('CANCEL'));
        return;
      }
      reject(new Error(message || '选择图片失败'));
    },
  });
});

/** 临时路径 → dataURL（base64），供 canvas 绘制与持久化 */
export const imageToDataUrl = (filePath = '') => new Promise((resolve, reject) => {
  if (!filePath) {
    reject(new Error('缺少图片路径'));
    return;
  }
  try {
    const base64 = uni.getFileSystemManager().readFileSync(filePath, 'base64');
    resolve(`data:image/png;base64,${base64}`);
  } catch (error) {
    reject(new Error(error?.message || '读取图片失败'));
  }
});

/** 从路径猜扩展名 */
export const guessExt = (path = '') => {
  const matched = String(path).match(/\.([a-z0-9]+)(?:\?|$)/i);
  return matched ? matched[1].toLowerCase() : 'png';
};
