<template>
  <view class="picker-mask" @tap.stop>
    <view class="picker-panel">
      <view class="picker-head">
        <text class="picker-title">选择皮影形象</text>
        <view class="picker-close" role="button" @tap="$emit('close')">关闭</view>
      </view>
      <text class="picker-desc">选择下一场的主角，武器统一使用宝剑。</text>
      <scroll-view scroll-y class="picker-scroll">
        <view class="picker-grid">
          <view v-for="item in characters" :key="item.id" class="character-choice" :class="{ selected: current === item.id }" role="button" @tap="$emit('select', item.id)">
            <image class="character-portrait" :src="item.thumb" mode="aspectFit" />
            <text class="character-name">{{ item.title }}</text>
            <text class="character-kind">{{ current === item.id ? '已选中' : item.kind === 'ai' ? '本次制作' : '内置皮影' }}</text>
          </view>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup>
defineProps({ characters: { type: Array, default: () => [] }, current: { type: String, default: '' } });
defineEmits(['select', 'close']);
</script>

<style scoped>
.picker-mask { position: absolute; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; background: #190e0bcc; }
.picker-panel { display: flex; flex-direction: column; width: 78%; max-height: 92%; padding: 15px; background: #332017; border: 1px solid #c39b5b; color: #f5e6c9; }
.picker-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
.picker-title { font-size: 19px; color: #ffdfa2; }
.picker-close { font-size: 12px; padding: 5px 9px; border: 1px solid #95794c; cursor: pointer; }
.picker-desc { font-size: 11px; color: #ceb388; margin-bottom: 10px; }
.picker-scroll { height: 170px; }
.picker-grid { display: flex; flex-wrap: wrap; gap: 10px; }
.character-choice { display: flex; flex-direction: column; align-items: center; width: 105px; padding: 6px; border: 1px solid #786049; cursor: pointer; }
.character-choice.selected { background: #5f3a25; border-color: #f0c77f; }
.character-portrait { width: 75px; height: 105px; }
.character-name { max-width: 100%; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.character-kind { font-size: 10px; color: #d6b277; margin-top: 4px; }
</style>
