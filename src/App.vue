<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { HomeFilled, Document, Tools, InfoFilled } from '@element-plus/icons-vue'
import HomePage from './pages/Home.vue'
import LogsPage from './pages/Logs.vue'
import DiagPage from './pages/Diag.vue'
import AboutPage from './pages/About.vue'

const active = ref('home')
const theme = ref(localStorage.getItem('dsh-panel-theme') || 'auto')

const pages = { home: HomePage, logs: LogsPage, diag: DiagPage, about: AboutPage }
const current = computed(() => pages[active.value] || HomePage)

const media = window.matchMedia('(prefers-color-scheme: dark)')

function applyTheme() {
  const dark = theme.value === 'dark' || (theme.value === 'auto' && media.matches)
  document.documentElement.classList.toggle('dark', dark)
}

watch(theme, (value) => {
  localStorage.setItem('dsh-panel-theme', value)
  applyTheme()
})

onMounted(() => {
  applyTheme()
  media.addEventListener('change', applyTheme)
})
</script>

<template>
  <el-container class="app-shell">
    <el-aside width="206px">
      <div class="side-menu">
        <div class="brand">
          <span class="brand-badge">DS</span>
          <span>DSH 控制面板</span>
        </div>
        <el-menu :default-active="active" @select="(k) => (active = k)">
          <el-menu-item index="home">
            <el-icon><HomeFilled /></el-icon>
            <span>启动</span>
          </el-menu-item>
          <el-menu-item index="logs">
            <el-icon><Document /></el-icon>
            <span>日志</span>
          </el-menu-item>
          <el-menu-item index="diag">
            <el-icon><Tools /></el-icon>
            <span>环境自检</span>
          </el-menu-item>
          <el-menu-item index="about">
            <el-icon><InfoFilled /></el-icon>
            <span>关于</span>
          </el-menu-item>
        </el-menu>
        <div class="menu-footer">
          <div style="margin-bottom: 8px">
            <el-radio-group v-model="theme" size="small">
              <el-radio-button value="auto">自动</el-radio-button>
              <el-radio-button value="light">浅色</el-radio-button>
              <el-radio-button value="dark">深色</el-radio-button>
            </el-radio-group>
          </div>
          <div>端口 3080 · 仅本机</div>
        </div>
      </div>
    </el-aside>
    <el-main style="padding: 0">
      <component :is="current" />
    </el-main>
  </el-container>
</template>
