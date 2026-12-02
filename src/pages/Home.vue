<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { VideoPlay, VideoPause, Refresh, Link, Monitor } from '@element-plus/icons-vue'

const status = ref({ running: false, starting: false, uptimeText: '', pids: [], port: 3080, version: '', tokenUrl: null, logFile: '' })
const busy = ref(false)
// 自定义头图；缺失时自动退回小火箭（保证别人 clone 下来也能用）
const heroSrc = ref('./hero.png')
const heroOk = ref(true)
const copied = ref(false)
let timer = null

async function refresh() {
  status.value = await dsh.status()
}

async function doStart() {
  busy.value = true
  const r = await dsh.start()
  ElMessage[r.ok ? 'success' : 'error'](r.message)
  for (let i = 0; i < 40; i++) {
    await new Promise((res) => setTimeout(res, 700))
    await refresh()
    if (status.value.running && status.value.portListening) break
  }
  busy.value = false
}

async function doStop() {
  const yes = await dsh.askStop()
  if (!yes) return
  busy.value = true
  const r = await dsh.stop()
  ElMessage[r.ok ? 'success' : 'warning'](r.message)
  await refresh()
  busy.value = false
}

async function doRestart() {
  const yes = await dsh.askStop()
  if (!yes) return
  busy.value = true
  const r = await dsh.restart()
  ElMessage[r.ok ? 'success' : 'warning'](r.message)
  for (let i = 0; i < 40; i++) {
    await new Promise((res) => setTimeout(res, 700))
    await refresh()
    if (status.value.running) break
  }
  busy.value = false
}

async function copyLink() {
  const url = await dsh.copyLink()
  copied.value = true
  ElMessage.success('已复制：' + url)
  setTimeout(() => (copied.value = false), 2000)
}

onMounted(() => {
  refresh()
  timer = setInterval(refresh, 1000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="page">
    <div class="hero">
      <img
        v-if="heroOk"
        :src="heroSrc"
        class="hero-icon"
        style="object-fit: cover; padding: 0"
        :style="{ opacity: status.running ? 1 : 0.55 }"
        @error="heroOk = false"
      />
      <div v-else class="hero-icon" :style="{ opacity: status.running ? 1 : 0.55 }">🚀</div>
      <div class="hero-title">
        <span :class="status.running ? 'ok-dot' : 'bad-dot'" />
        {{ status.running ? 'DSH 已启动' : 'DSH 未运行' }}
      </div>
      <div class="hero-sub">
        <template v-if="status.running">
          {{ status.uptimeText }} · PID {{ status.pids.join(', ') }} · 端口 {{ status.port }}
          {{ status.portListening ? '监听中' : '未监听' }}
        </template>
        <template v-else-if="status.starting">正在启动，首次加载要等一会儿…</template>
        <template v-else>点「启动」拉起服务，启动成功后可以一键打开聊天面板</template>
      </div>

      <div class="hero-actions">
        <el-button
          v-if="!status.running"
          type="primary"
          size="large"
          :icon="VideoPlay"
          :loading="busy"
          @click="doStart"
        >
          启 动
        </el-button>
        <el-button v-else type="danger" size="large" :icon="VideoPause" :loading="busy" @click="doStop">
          停 止
        </el-button>
        <el-button size="large" :icon="Refresh" :disabled="!status.running || busy" @click="doRestart">
          重 启
        </el-button>
        <el-button size="large" :icon="Monitor" :disabled="!status.running" @click="dsh.openPanel()">
          打开面板
        </el-button>
        <el-button size="large" :icon="Link" :disabled="!status.running" @click="copyLink">
          {{ copied ? '已复制' : '复制链接' }}
        </el-button>
      </div>

      <div class="hint-row">
        <el-tag :type="status.clash ? 'success' : 'warning'" effect="plain" size="small">
          {{ status.clash ? 'Clash 7897 在监听' : 'Clash 7897 没开（联网工具会失败）' }}
        </el-tag>
        <el-tag v-if="status.tokenUrl" type="info" effect="plain" size="small">已拿到带 token 的链接</el-tag>
        <el-tag v-else type="info" effect="plain" size="small">没有 token 链接（重启后才有）</el-tag>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-card">
        <div class="k">版本</div>
        <div class="v">{{ status.version || '未知' }}</div>
      </div>
      <div class="meta-card">
        <div class="k">源码目录</div>
        <div class="v">{{ status.repo || '—' }}</div>
      </div>
      <div class="meta-card">
        <div class="k">启动日志</div>
        <div class="v">{{ status.logFile || '—' }}</div>
      </div>
    </div>
  </div>
</template>
