<!-- 每一页都有的：一圈粗黑边框，右下角的页码。照 Overleaf 那套 Jacquenetta 主题的样子。 -->
<template>
  <div class="jq-frame" />
  <div class="jq-page">{{ $page }} / {{ $nav.total }}</div>
</template>
