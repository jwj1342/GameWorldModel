<!-- 示意图里的细箭头。dir 是 right 或 left，w 是长度（像素）。 -->
<script setup>
defineProps({ dir: { type: String, default: 'right' }, w: { type: Number, default: 64 } })
</script>

<template>
  <svg :width="w" height="14" :viewBox="`0 0 ${w} 14`" :style="dir === 'left' ? 'transform: scaleX(-1)' : ''">
    <line x1="0" y1="7" :x2="w - 9" y2="7" stroke="#757575" stroke-width="1.4" />
    <path :d="`M${w - 10},2.5 L${w},7 L${w - 10},11.5 Z`" fill="#757575" />
  </svg>
</template>
