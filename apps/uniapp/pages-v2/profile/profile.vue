<!--
  实现功能：个人中心页「我的」（登录 / 订阅中心 / 分享中心）
  职责：
    1) 登录：展示登录态与 mock 标识，支持头像/昵称编辑、一键登录、退出登录；
    2) 订阅：答题提醒 / 活动提醒两项，展示模板配置与订阅状态，授权后调用服务端发送；
    3) 分享：邀请好友（落地 entry 页 scene=u-用户）与专属入馆码（小程序码 mine=1）。
  接口：/api/app/auth/me、/auth/profile、/notify/subscribe、/notify/logs、/qr?mine=1
-->
<template>
  <ArtPageShell :bg="artAssets.map.bg" scroll with-bottom-nav overlay="linear-gradient(180deg, rgba(25,12,8,0.2), rgba(25,12,8,0.66))">
    <ArtTopBar title="我的" :show-share="true" />
    <view class="profile-page">
      <!-- 账号 / 登录 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">账号</text>
          <text class="card-state" :class="{ 'is-mock': mock }">{{ stateText }}</text>
        </view>
        <view class="identity">
          <button class="avatar-btn" open-type="chooseAvatar" @chooseavatar="onChooseAvatar">
            <image
              v-if="avatarPreview || user?.avatarUrl"
              class="avatar-img"
              :src="avatarPreview || user.avatarUrl"
              mode="aspectFill"
            />
            <text v-else class="avatar-text">影</text>
          </button>
          <view class="identity-main">
            <input
              class="nick-input"
              type="nickname"
              :value="nickDraft"
              maxlength="32"
              placeholder="点击填写昵称（可留空）"
              placeholder-class="nick-placeholder"
              @input="onNickInput"
            />
            <text class="identity-hint">
              {{ isLoggedIn ? '点击头像可更换；昵称保存后同步到账号' : '浏览无需登录；登录后可保存昵称、接收提醒与生成专属入馆码' }}
            </text>
            <view class="identity-actions">
              <view v-if="!isLoggedIn" class="mini-btn primary" role="button" @click="doLogin">微信一键登录</view>
              <view v-else class="mini-btn primary" role="button" @click="saveProfile">{{ saving ? '保存中…' : '保存资料' }}</view>
              <view v-if="isLoggedIn" class="mini-btn ghost" role="button" @click="doLogout">退出登录</view>
            </view>
          </view>
        </view>
      </view>

      <!-- 订阅中心 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">订阅中心</text>
          <text class="card-state">{{ subscribeReady ? '订阅服务就绪' : '模板待配置' }}</text>
        </view>
        <view v-for="item in subscribeItems" :key="item.kind" class="sub-row">
          <view class="sub-info">
            <text class="sub-name">{{ item.name }}</text>
            <text class="sub-desc">{{ item.desc }}</text>
          </view>
          <view
            class="mini-btn"
            :class="subLabelClass(item.kind)"
            role="button"
            @click="subscribe(item.kind)"
          >{{ subLabel(item) }}</view>
        </view>
        <view v-if="logs.length" class="sub-logs">
          <text class="sub-logs-title">最近订阅记录</text>
          <text v-for="log in logs" :key="log.id" class="sub-log">{{ formatLog(log) }}</text>
        </view>
      </view>

      <!-- 分享中心 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">分享中心</text>
          <text class="card-state">好友点开落到入馆页</text>
        </view>
        <view class="share-actions">
          <button class="mini-btn primary share-btn" open-type="share">邀请好友同游</button>
          <view class="mini-btn" role="button" @click="goEntry">打开入馆页</view>
        </view>
        <view class="qr-box">
          <image
            v-if="myQrUrl && !qrFailed"
            class="qr-img"
            :src="myQrUrl"
            mode="aspectFit"
            @error="qrFailed = true"
          />
          <text v-else class="qr-tip">{{ qrTip }}</text>
          <text class="qr-caption">好友扫码进入「皮影云幕」</text>
        </view>
      </view>
    </view>
    <ArtBottomNav current-tab="profile" :region="currentRegion" />
  </ArtPageShell>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShow, onShareAppMessage } from '@dcloudio/uni-app';
import { useRouter } from '@/adapters/router.js';
import ArtPageShell from '@/components/art-v2/ArtPageShell.vue';
import ArtTopBar from '@/components/art-v2/ArtTopBar.vue';
import ArtBottomNav from '@/components/art-v2/ArtBottomNav.vue';
import { artAssets } from '@/config/artAssets.js';
import { qrImageUrl, sendSubscribe, fetchSubscribeLogs, updateProfile } from '@/api/app.js';
import { useAuth } from '@/store/auth.js';
import { getCurrentRegion } from '@/utils/navigation.js';
import { subscribeTimeValue, subscribeMiniProgramState } from '@/utils/subscribe.js';

const router = useRouter();
const currentRegion = getCurrentRegion();
const { user, mock, isLoggedIn, appConfig, silentLogin, loadAppConfig, logout } = useAuth();

const nickDraft = ref('');
const avatarPreview = ref('');
const qrFailed = ref(false);
const logs = ref([]);
const saving = ref(false);
const subscribed = reactive({ quiz: false, event: false });

const SUBSCRIBE_ITEMS = [
  { kind: 'quiz', name: '知识挑战提醒', desc: '下次挑战开放时提醒你回来答题', notify: '皮影挑战提醒' },
  { kind: 'event', name: '活动提醒', desc: '展馆活动、新内容上线时通知你', notify: '皮影展馆活动提醒' },
];

const subscribeItems = computed(() => SUBSCRIBE_ITEMS.map(item => ({
  ...item,
  templateId: appConfig.value?.templates?.[item.kind] || '',
})));

const subscribeReady = computed(() => subscribeItems.value.some(item => item.templateId));

const stateText = computed(() => {
  if (!isLoggedIn.value) return '未登录';
  return mock.value ? '演示模式（mock）' : '已登录';
});

const myQrUrl = computed(() => (isLoggedIn.value && !qrFailed.value ? qrImageUrl('', { mine: true, width: 280 }) : ''));

const qrTip = computed(() => {
  if (!isLoggedIn.value) return '登录后可生成你的专属入馆码';
  if (mock.value) return '演示模式下小程序码为占位图；配置真实 AppID 后显示正式码';
  return '专属入馆码生成中（可长按保存或转发）';
});

const syncForm = () => {
  nickDraft.value = user.value?.nickname || '';
  avatarPreview.value = '';
};

const loadLogs = async () => {
  if (!isLoggedIn.value) {
    logs.value = [];
    return;
  }
  try {
    const data = await fetchSubscribeLogs(10);
    const list = Array.isArray(data?.logs) ? data.logs : [];
    logs.value = list;
    for (const log of list) {
      if (log.kind === 'quiz' || log.kind === 'event') {
        if (log.status === 'accepted' || log.status === 'mock') subscribed[log.kind] = true;
      }
    }
  } catch (error) {
    console.warn('[profile] 读取订阅记录失败：', error?.message || error);
  }
};

const doLogin = async () => {
  const result = await silentLogin();
  syncForm();
  if (result) {
    uni.showToast({ title: '登录成功', icon: 'none' });
    loadLogs();
  } else {
    uni.showToast({ title: '登录失败，请稍后再试', icon: 'none' });
  }
};

const doLogout = () => {
  logout();
  syncForm();
  logs.value = [];
  subscribed.quiz = false;
  subscribed.event = false;
  qrFailed.value = false;
  uni.showToast({ title: '已退出登录', icon: 'none' });
};

const onChooseAvatar = (event) => {
  const url = event?.detail?.avatarUrl || '';
  if (url) avatarPreview.value = url;
};

const onNickInput = (event) => {
  nickDraft.value = event?.detail?.value || '';
};

const saveProfile = async () => {
  if (saving.value || !isLoggedIn.value) return;
  saving.value = true;
  try {
    const result = await updateProfile({
      nickname: String(nickDraft.value || '').trim(),
      avatarUrl: avatarPreview.value || '',
    });
    if (result?.user) user.value = result.user;
    syncForm();
    uni.showToast({ title: '已保存', icon: 'none' });
  } catch (error) {
    uni.showToast({ title: error?.message || '保存失败', icon: 'none' });
  } finally {
    saving.value = false;
  }
};

const subLabel = (item) => {
  if (!item.templateId) return '模板待配置';
  return subscribed[item.kind] ? '已订阅' : '订阅提醒';
};

const subLabelClass = (kind) => {
  const item = subscribeItems.value.find(entry => entry.kind === kind);
  if (!item?.templateId) return 'disabled';
  return subscribed[kind] ? 'done' : '';
};

/** 知识挑战最近一次结果（用于「安全知识答题详情通知」模板的题目数/答对数） */
const readLastQuizResult = () => {
  try {
    const saved = uni.getStorageSync('piying_quiz_last');
    const total = Number(saved?.total);
    const score = Number(saved?.score);
    if (Number.isFinite(total) && total > 0 && Number.isFinite(score)) return { total, score };
  } catch (error) {
    /* 读缓存失败用默认值 */
  }
  return { total: 5, score: 0 };
};

/**
 * 订阅消息模板字段（以公众平台“我的模板”为准）：
 *  - 会员活动提醒（event）：活动名称 thing1 / 备注 thing2 / 推送时间 time3 / 时间 time4
 *  - 安全知识答题详情通知（quiz）：题目数 number2 / 答对数 number3
 */
const buildSubscribeData = (kind, item) => {
  if (kind === 'quiz') {
    const { total, score } = readLastQuizResult();
    return {
      number2: { value: String(total) },
      number3: { value: String(score) },
    };
  }
  return {
    thing1: { value: item.notify },
    thing2: { value: '点击查看活动详情' },
    time3: { value: subscribeTimeValue() },
    time4: { value: subscribeTimeValue(60) },
  };
};

const subscribe = (kind) => {
  const item = subscribeItems.value.find(entry => entry.kind === kind);
  if (!item) return;
  if (!item.templateId) {
    uni.showToast({ title: '订阅模板未配置', icon: 'none' });
    return;
  }
  if (typeof uni.requestSubscribeMessage !== 'function') {
    uni.showToast({ title: '当前环境不支持订阅', icon: 'none' });
    return;
  }
  // 授权必须在 tap 同步栈内发起；登录与发送放到回调里异步补齐
  uni.requestSubscribeMessage({
    tmplIds: [item.templateId],
    success: (result) => {
      if (result?.[item.templateId] !== 'accept') {
        uni.showToast({ title: '未开启提醒', icon: 'none' });
        return;
      }
      subscribed[kind] = true;
      uni.showToast({ title: `已订阅${item.name}`, icon: 'none' });
      (async () => {
        try {
          if (!isLoggedIn.value) await silentLogin();
        } catch (error) {
          // 登录失败也尝试发送一次，由服务端返回明确错误
        }
        try {
          await sendSubscribe({
            kind,
            page: 'pages-v2/profile/profile',
            state: subscribeMiniProgramState(),
            data: buildSubscribeData(kind, item),
          });
          loadLogs();
        } catch (error) {
          console.warn('[profile] 订阅发送失败：', error?.message || error);
        }
      })();
    },
    fail: () => uni.showToast({ title: '订阅失败', icon: 'none' }),
  });
};

const formatLog = (log) => {
  const kindName = log.kind === 'quiz' ? '答题提醒' : log.kind === 'event' ? '活动提醒' : '订阅';
  const statusName = log.status === 'mock' ? '演示发送' : log.status === 'accepted' ? '已发送' : '已拒绝';
  const time = String(log.createdAt || '').replace('T', ' ').slice(0, 16);
  return `${kindName} · ${statusName}${time ? ` · ${time}` : ''}`;
};

const goEntry = () => {
  router.push('/entry');
};

const sharePath = () => {
  const uid = user.value?.id;
  return uid ? `/pages-v2/entry/entry?scene=u-${uid}` : '/pages-v2/entry/entry';
};

onShareAppMessage(() => ({
  title: '皮影云幕 · 同游非遗数字馆',
  path: sharePath(),
}));

onLoad(() => {
  syncForm();
  loadAppConfig().catch(() => {});
});

onShow(() => {
  syncForm();
  if (isLoggedIn.value) loadLogs();
});
</script>

<style scoped>
.profile-page {
  padding: 16rpx 32rpx 40rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.card {
  padding: 32rpx;
  border-radius: 20rpx;
  border: 2rpx solid rgba(255, 179, 0, 0.34);
  background: rgba(31, 19, 13, 0.84);
  box-shadow: 0 16rpx 40rpx rgba(0, 0, 0, 0.35);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 20rpx;
}

.card-title {
  font-size: 32rpx;
  font-weight: 700;
  color: #ffd166;
  font-family: var(--art-font-title);
  letter-spacing: 2rpx;
}

.card-state {
  font-size: 22rpx;
  color: rgba(255, 248, 225, 0.62);
}

.card-state.is-mock {
  color: #ffb300;
}

.identity {
  display: flex;
  gap: 24rpx;
  align-items: flex-start;
}

.avatar-btn {
  width: 112rpx;
  height: 112rpx;
  min-width: 112rpx;
  padding: 0;
  margin: 0;
  border: 2rpx solid rgba(255, 179, 0, 0.5);
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.25);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.avatar-btn::after {
  border: none;
}

.avatar-img {
  width: 100%;
  height: 100%;
}

.avatar-text {
  font-size: 44rpx;
  color: #ffd166;
  font-family: var(--art-font-title);
}

.identity-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.nick-input {
  height: 64rpx;
  padding: 0 18rpx;
  border-radius: 10rpx;
  border: 1rpx solid rgba(255, 179, 0, 0.35);
  background: rgba(0, 0, 0, 0.22);
  color: #fff8e1;
  font-size: 28rpx;
}

.nick-placeholder {
  color: rgba(255, 248, 225, 0.4);
}

.identity-hint {
  font-size: 22rpx;
  line-height: 1.5;
  color: rgba(255, 248, 225, 0.55);
}

.identity-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 4rpx;
}

.mini-btn {
  padding: 14rpx 28rpx;
  border-radius: 10rpx;
  text-align: center;
  font-size: 26rpx;
  color: #fff8e1;
  border: 1rpx solid rgba(255, 179, 0, 0.42);
  background: rgba(93, 64, 55, 0.42);
}

.mini-btn.primary {
  color: #3e2723;
  background: linear-gradient(180deg, #ffd166, #ffb300);
  border-color: #ffb300;
}

.mini-btn.ghost {
  background: transparent;
  color: rgba(255, 248, 225, 0.75);
}

.mini-btn.done {
  color: #ffb300;
  border-color: rgba(255, 179, 0, 0.5);
  background: rgba(178, 58, 46, 0.22);
}

.mini-btn.disabled {
  opacity: 0.55;
}

.share-btn {
  flex: 1;
  line-height: 1.4;
  padding: 14rpx 0;
}

.share-btn::after {
  border: none;
}

.sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding: 18rpx 0;
  border-top: 1rpx solid rgba(255, 179, 0, 0.14);
}

.sub-row:first-of-type {
  border-top: none;
}

.sub-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.sub-name {
  font-size: 28rpx;
  color: #fff8e1;
}

.sub-desc {
  font-size: 22rpx;
  color: rgba(255, 248, 225, 0.55);
}

.sub-logs {
  margin-top: 12rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid rgba(255, 179, 0, 0.14);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.sub-logs-title {
  font-size: 22rpx;
  color: rgba(255, 179, 0, 0.7);
}

.sub-log {
  font-size: 22rpx;
  color: rgba(255, 248, 225, 0.6);
}

.share-actions {
  display: flex;
  gap: 16rpx;
}

.qr-box {
  margin-top: 20rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  padding: 20rpx;
  border: 1rpx dashed rgba(255, 179, 0, 0.38);
  border-radius: 12rpx;
}

.qr-img {
  width: 280rpx;
  height: 280rpx;
}

.qr-tip {
  font-size: 22rpx;
  line-height: 1.5;
  text-align: center;
  color: rgba(255, 248, 225, 0.55);
}

.qr-caption {
  font-size: 20rpx;
  color: rgba(255, 179, 0, 0.66);
}
</style>
