<template>
  <div class="layout-page">
    <aside class="sidebar">
      <div class="brand">
        <span class="logo">✉</span>
        <span>邮箱管家</span>
      </div>

      <div class="menu-list">
        <button
          v-for="item in menuItems"
          :key="item.routeName"
          class="menu-item"
          :class="{ active: route.name === item.routeName }"
          @click="go(item.routeName)"
        >
          {{ item.title }}
        </button>
      </div>
      <div class="sidebar-footer">
        <el-button class="sidebar-logout" text @click="logout">退出登录</el-button>
      </div>
    </aside>

    <main class="main-panel">
      <section class="page-content">
        <router-view />
      </section>
    </main>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import router from '@/router'

const menuItems = [
  { title: '总览', routeName: 'home' },
  { title: '邮箱列表', routeName: 'email' },
  { title: '重要邮箱', routeName: 'important' },
]

const route = useRoute()

const pageTitle = computed(() => {
  if (route.name === 'email') return '邮箱列表'
  if (route.name === 'important') return '重要邮箱'
  return '控制台总览'
})

const go = (name: string) => {
  router.push({ name })
}

const logout = async () => {
  try {
    await fetch('/auth/logout', {
      method: 'POST',
      credentials: 'include',
    })
    ElMessage.success('已退出登录')
  } finally {
    router.replace('/login')
  }
}
</script>

<style scoped>
.layout-page {
  min-height: 100vh;
  display: flex;
  background: #f2f5fb;
}

.sidebar {
  position: relative;
  width: 250px;
  min-height: 100vh;
  background: linear-gradient(180deg, #5ea0ff 0%, #4f86f2 100%);
  color: #fff;
  padding: 26px 20px;
  box-sizing: border-box;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 30px;
  font-weight: 700;
}

.logo {
  width: 40px;
  height: 40px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.menu-list {
  margin-top: 30px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.menu-item {
  border: none;
  height: 46px;
  border-radius: 12px;
  text-align: left;
  padding: 0 16px;
  color: #eaf2ff;
  background: transparent;
  font-size: 16px;
  cursor: pointer;
}

.menu-item.active,
.menu-item:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.sidebar-footer {
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: 22px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  padding-top: 12px;
}

.sidebar-logout {
  width: 100%;
  justify-content: flex-start;
  color: #eef5ff;
  padding-left: 16px;
}

.sidebar-logout:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.14);
}

.main-panel {
  flex: 1;
  min-width: 0;
}

.page-content {
  padding: 18px 24px 24px;
}

@media (max-width: 900px) {
  .sidebar {
    width: 180px;
  }

}
</style>
