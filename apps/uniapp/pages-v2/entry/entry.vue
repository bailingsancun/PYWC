<!--
  实现功能：扫码入馆落地页
  职责：
    1) 解析小程序码 scene（如 r-shaanxi / e-activity / u-123）或普通 query；
    2) 地区码直接进入该地区的皮影展示；活动码进入知识挑战；
    3) 无参数时作为「入馆欢迎页」，提供开始寻影 / 知识挑战 / AI 讲解入口。
  说明：scene 受微信 32 字符限制，地区用拼音短码，本页做拼音 → 中文映射。
-->
<template>
  <ArtPageShell :bg="artAssets.map.bg" with-bottom-nav overlay="rgba(14, 8, 5, 0.16)">
    <view class="entry-page">
      <view class="entry-card">
        <text class="entry-kicker">{{ kicker }}</text>
        <text class="entry-title">{{ title }}</text>
        <text class="entry-desc">{{ desc }}</text>

        <view v-if="payload?.type === 'event'" class="entry-subscribe" role="button" @tap="subscribeEvent">
          <text class="entry-subscribe-text">{{ subscribed ? '已订阅活动提醒' : '订阅活动提醒' }}</text>
        </view>

        <view class="entry-actions">
          <view class="entry-btn primary" role="button" @tap="goMain">
            {{ actionText }}
          </view>
          <view class="entry-btn" role="button" @tap="goQuiz">知识挑战</view>
        </view>

        <view v-if="sceneText" class="entry-scene">
          <text class="entry-scene-label">场景码</text>
          <text class="entry-scene-value">{{ sceneText }}</text>
        </view>

        <view class="entry-qr">
          <image
            v-if="!isMock && !qrFailed"
            class="entry-qr-img"
            :src="sampleQrUrl"
            mode="aspectFit"
            @error="qrFailed = true"
          />
          <text v-else class="entry-qr-tip">演示模式：配置 AppID/Secret 后这里会显示真实的小程序码（服务端 /api/app/qr）。</text>
          <text v-if="!isMock && !qrFailed" class="entry-qr-caption">示例入馆码 · 长按可保存或转发</text>
        </view>

        <text class="entry-note">右下角「影」是 AI 讲解员，可以问它「皮影怎么做」「带我去看陕西皮影」。</text>
      </view>
    </view>
  </ArtPageShell>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { useRouter } from '@/adapters/router.js';
import ArtPageShell from '@/components/art-v2/ArtPageShell.vue';
import { artAssets } from '@/config/artAssets.js';
import { saveRegion } from '@/utils/navigation.js';
import { subscribeTimeValue, subscribeMiniProgramState } from '@/utils/subscribe.js';
import { qrImageUrl, sendSubscribe } from '@/api/app.js';
import { useAuth } from '@/store/auth.js';

/** 小程序码 scene 里可用的地区拼音短码 → 中文（与地区条 10 省一致） */
const REGION_BY_CODE = {
  liaoning: '辽宁',
  hebei: '河北',
  shanxi: '山西',
  zhejiang: '浙江',
  fujian: '福建',
  hubei: '湖北',
  guangdong: '广东',
  sichuan: '四川',
  shaanxi: '陕西',
  gansu: '甘肃',
};

const router = useRouter();
const sceneText = ref('');
const payload = ref(null);
const qrFailed = ref(false);
const subscribed = ref(false);
const { appConfig, loadAppConfig, isLoggedIn, silentLogin } = useAuth();
const isMock = computed(() => appConfig.value?.mock !== false || !appConfig.value?.appidConfigured);
const eventTemplateId = computed(() => appConfig.value?.templates?.event || '');
const sampleQrUrl = ref(qrImageUrl('r-shaanxi'));

/** 活动码落地时订阅活动提醒：授权必须在 tap 同步栈内发起，登录与发送放到回调里异步补齐 */
const subscribeEvent = () => {
  const templateId = eventTemplateId.value;
  if (!templateId) {
    uni.showToast({ title: '未配置活动订阅模板', icon: 'none' });
    return;
  }
  if (typeof uni.requestSubscribeMessage !== 'function') {
    uni.showToast({ title: '当前环境不支持订阅', icon: 'none' });
    return;
  }
  // 注意：这里不能先 await 登录——await 之后微信会判定不是用户手势，订阅直接 fail
  uni.requestSubscribeMessage({
    tmplIds: [templateId],
    success: (result) => {
      if (result?.[templateId] !== 'accept') {
        uni.showToast({ title: '未开启提醒', icon: 'none' });
        return;
      }
      subscribed.value = true;
      uni.showToast({ title: '已订阅活动提醒', icon: 'none' });
      // 授权完成后再补登录态并让服务端发一条（失败只记日志，不影响已获得的订阅）
      (async () => {
        try {
          if (!isLoggedIn.value) await silentLogin();
        } catch (error) {
          // 登录失败也让下面的 sendSubscribe 尝试一次，服务端会返回明确错误
        }
        try {
          await sendSubscribe({
            kind: 'event',
            page: 'pages-v2/entry/entry',
            state: subscribeMiniProgramState(),
            data: {
              thing1: { value: '皮影展馆活动提醒' },
              thing2: { value: '点击查看活动详情' },
              time3: { value: subscribeTimeValue() },
              time4: { value: subscribeTimeValue(60) },
            },
          });
        } catch (error) {
          console.warn('[entry] 活动订阅发送失败：', error?.message || error);
        }
      })();
    },
    fail: () => uni.showToast({ title: '订阅失败', icon: 'none' }),
  });
};

const parseScene = (raw) => {
  let value = String(raw || '').trim();
  try {
    value = decodeURIComponent(value);
  } catch (error) {
    // 保留原值
  }
  if (!value) return null;
  const index = value.indexOf('-');
  const kind = index > 0 ? value.slice(0, index) : value;
  const arg = index > 0 ? value.slice(index + 1) : '';
  if (kind === 'r' && arg) {
    const region = REGION_BY_CODE[arg.toLowerCase()] || arg;
    return { type: 'region', region };
  }
  if (kind === 'e' && arg) return { type: 'event', id: arg };
  if (kind === 'u' && arg) return { type: 'user', id: arg };
  return { type: 'text', text: value.slice(0, 32) };
};

const kicker = computed(() => {
  if (payload.value?.type === 'region') return '扫码入馆 · 地区导览';
  if (payload.value?.type === 'event') return '扫码入馆 · 限定活动';
  if (payload.value?.type === 'user') return '扫码入馆 · 好友邀请';
  return '扫码入馆';
});

const title = computed(() => {
  if (payload.value?.type === 'region') return `${payload.value.region}皮影`;
  if (payload.value?.type === 'event') return '限时活动：光影知识挑战';
  if (payload.value?.type === 'user') return '朋友邀你同游皮影云幕';
  return '皮影云幕 · 非遗数字馆';
});

const desc = computed(() => {
  if (payload.value?.type === 'region') {
    return '已为你定位到该地区的皮影流派，继续往下看展品、工艺与唱腔。';
  }
  if (payload.value?.type === 'event') {
    return '答完 5 道皮影知识题，看看你能拿几分；答完可以订阅提醒，不错过下一场活动。';
  }
  if (payload.value?.type === 'user') {
    return '一灯一影，一偶一世界。从地图寻影开始，走进皮影的形、艺、史、韵。';
  }
  return '点亮地图上的地区，观看影人、读工序、听唱腔，也可以随时问 AI 讲解员。';
});

const actionText = computed(() => (payload.value?.type === 'region' ? '进入展品' : '开始寻影'));

const goMain = () => {
  if (payload.value?.type === 'region') {
    saveRegion(payload.value.region);
    router.replace({ path: '/display', query: { region: payload.value.region } });
    return;
  }
  router.replace('/select');
};

const goQuiz = () => {
  router.push('/quiz');
};

onLoad((options = {}) => {
  // 扫码进入时参数在 options.scene；普通分享/链接走 query
  const raw = options.scene || options.s || options.region || '';
  const parsed = parseScene(raw) || (options.region ? { type: 'region', region: options.region } : null);
  payload.value = parsed;
  sceneText.value = raw ? String(raw) : '';
  // 有明确地区时不必强制跳转：让用户看到落地文案后再决定，避免扫码即跳走
  loadAppConfig().catch(() => {});
});
</script>

<style scoped>
.entry-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 160rpx 48rpx 220rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.entry-card {
  width: 100%;
  max-width: 640rpx;
  padding: 56rpx 44rpx;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  background: rgba(31, 19, 13, 0.82);
  border: 2rpx solid rgba(255, 179, 0, 0.34);
  border-radius: 20rpx;
  box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(6rpx);
}

.entry-kicker {
  font-size: 24rpx;
  letter-spacing: 4rpx;
  color: #ffb300;
}

.entry-title {
  font-size: 52rpx;
  line-height: 1.3;
  color: #fff8e1;
  font-family: STKaiti, KaiTi, serif;
}

.entry-desc {
  font-size: 28rpx;
  line-height: 1.7;
  color: rgba(255, 248, 225, 0.8);
}

.entry-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 16rpx;
}

.entry-btn {
  flex: 1;
  padding: 22rpx 0;
  text-align: center;
  font-size: 28rpx;
  border-radius: 12rpx;
  color: #fff8e1;
  border: 2rpx solid rgba(255, 179, 0, 0.42);
  background: rgba(93, 64, 55, 0.42);
}

.entry-btn.primary {
  color: #3e2723;
  background: linear-gradient(180deg, #ffd166, #ffb300);
  border-color: #ffb300;
}

.entry-scene {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 8rpx;
}

.entry-scene-label {
  font-size: 22rpx;
  color: rgba(255, 179, 0, 0.72);
}

.entry-scene-value {
  font-size: 22rpx;
  color: rgba(255, 248, 225, 0.6);
  font-family: monospace;
  word-break: break-all;
}

.entry-note {
  margin-top: 8rpx;
  font-size: 22rpx;
  line-height: 1.6;
  color: rgba(255, 248, 225, 0.52);
}

.entry-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
  margin-top: 8rpx;
  padding: 20rpx;
  border: 1rpx dashed rgba(255, 179, 0, 0.38);
  border-radius: 12rpx;
}

.entry-qr-img {
  width: 280rpx;
  height: 280rpx;
}

.entry-qr-tip {
  font-size: 22rpx;
  line-height: 1.6;
  text-align: center;
  color: rgba(255, 248, 225, 0.6);
}

.entry-qr-caption {
  font-size: 20rpx;
  color: rgba(255, 179, 0, 0.66);
}

.entry-subscribe {
  margin-top: 8rpx;
  padding: 18rpx 0;
  text-align: center;
  border-radius: 12rpx;
  border: 1rpx solid rgba(255, 179, 0, 0.42);
  background: rgba(178, 58, 46, 0.18);
}

.entry-subscribe-text {
  font-size: 24rpx;
  color: #ffd166;
}
</style>
