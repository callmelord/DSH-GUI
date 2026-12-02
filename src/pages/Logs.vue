<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Document, Refresh, VideoPause, VideoPlay } from '@element-plus/icons-vue'

const text = ref('')
const lines = ref(400)
const auto = ref(true)
const box = ref(null)
let timer = null

async function load() {
  text.value = await dsh.logs(lines.value)
  requestAnimationFrame(() => {
    if (box.value) box.value.scrollTop = box.value.scrollHeight
  })
}

function toggleAuto() {
  auto.value = !auto.value
  if (auto.value) load()
}

onMounted(async () => {
  await load()
  timer = setInterval(() => {
    if (auto.value) load()
  }, 2000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="page">
    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 14px; flex-wrap: wrap">
      <el-text size="large" style="font-weight: 700; font-size: 17px">启动日志</el-text>
      <el-tag v-if="auto" type="success" effect="plain" size="small">实时刷新中</el-tag>
      <div style="margin-left: auto; display: flex; gap: 8px">
        <el-select v-model="lines" style="width: 108px" size="default" @change="load">
          <el-option :value="200" label="200 行" />
          <el-option :value="400" label="400 行" />
          <el-option :value="1000" label="1000 行" />
        </el-select>
        <el-button :icon="auto ? VideoPause : VideoPlay" @click="toggleAuto">
          {{ auto ? '暂停' : '继续' }}
        </el-button>
        <el-button :icon="Refresh" @click="load">刷新</el-button>
        <el-button :icon="Document" @click="dsh.openPath('logs')">打开目录</el-button>
      </div>
    </div>
    <div ref="box" class="log-box">{{ text || '（暂无日志）' }}</div>
  </div>
</template>
