<!-- 底部 -->
<script setup lang="ts">
import useWebsiteStore from "@/store/modules/website.ts";

const useWebsite = useWebsiteStore()
const route = useRoute()

</script>
<template>
  <div class="Footer" :class="{ 'ocean-footer': route.name === 'home' }">
    <!-- 文章页脚 -->
    <div class="footer_container">
      <div class="footer_text">
        <div>&copy;{{ useWebsite.webInfo?.websiteName }}</div>
        <!-- 备案号暂时隐藏，需要时恢复此行（数据仍由 recordInfo 字段承载）：
        <div>备案号：<a href="https://beian.miit.gov.cn">{{ useWebsite.webInfo?.recordInfo }}</a></div>
        -->
      </div>
    </div>
  </div>
</template>
<style lang="scss" scoped>
.Footer {
  box-shadow: 0 0 10px 10px rgba(0, 0, 0, 0.1);
  width: 100%;
  height: 100px;
  // 渐变底部
  background: var(--mao-bg-footer);
}

.footer_container {
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
}

.Footer.ocean-footer {
  background: #041b28;
  box-shadow: none;
  border-top: 1px solid #214050;
}

.footer_text {
  line-height: 20px;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  color: #fff;
}

</style>
