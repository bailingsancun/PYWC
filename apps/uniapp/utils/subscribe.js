/**
 * 实现功能：订阅消息发送辅助
 * 职责：
 *   - subscribeTimeValue(offsetMinutes=0)：time 类型关键词的时间值（微信要求“YYYY年M月D日 HH:mm”格式），
 *     可选分钟偏移（如活动时间取当前时间 +60 分钟）；
 *   - subscribeMiniProgramState()：当前小程序版本环境（developer/trial/formal），
 *     作为订阅消息 miniprogram_state 传给服务端，使体验版/正式版点击通知能打开对应版本页面。
 */
export const subscribeTimeValue = (offsetMinutes = 0) => {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const subscribeMiniProgramState = () => {
  try {
    const env = uni.getAccountInfoSync?.()?.miniProgram?.envVersion;
    if (env === 'release') return 'formal';
    if (env === 'trial') return 'trial';
    return 'developer';
  } catch (error) {
    return 'developer';
  }
};
