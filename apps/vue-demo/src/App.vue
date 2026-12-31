<script setup lang="ts">
import {
  buildGamePageUrl,
  clearSessionConfigOverrides,
  createBaseConfigFromEnv,
  createConfigFromEnv,
  DEFAULT_WEB_GAMES,
  findDirectGame,
  formatTerminalLabel,
  getMissingConfigReason,
  hasSessionConfigOverrides,
  type LaunchGameOverrides,
  type QuickStartConfig,
  saveSessionConfigDiff,
} from '@hello-sud/quickstart-core'
import { reactive, ref } from 'vue'
import SettingsModal from './components/SettingsModal.vue'

const env = import.meta.env as Record<string, string | undefined>
const envBase = createBaseConfigFromEnv(env)
const config = reactive<QuickStartConfig>({ ...createConfigFromEnv(env) })
const hasOverrides = ref(hasSessionConfigOverrides())
const resetVersion = ref(0)

const defaultGameId = env.VITE_SUD_DEFAULT_GAME_ID ?? ''

const manualGameId = ref(defaultGameId)
const settingsOpen = ref(false)
const settingsNotice = ref<string | null>(null)
const pendingLaunch = ref<LaunchGameOverrides | null>(null)

function persistHomeConfig() {
  saveSessionConfigDiff(envBase, { ...config })
  hasOverrides.value = hasSessionConfigOverrides()
}

function selectTerminal(terminal: 1 | 2) {
  config.terminal = terminal
  persistHomeConfig()
}

function openGameInNewTab(target: LaunchGameOverrides) {
  const gameId = (target.gameId ?? '').trim()
  if (!gameId) return
  persistHomeConfig()
  const url = buildGamePageUrl({
    gameId,
    terminal: target.terminal ?? config.terminal,
    zoneId: target.zoneId ?? config.zoneId,
    query: target.query ?? config.query,
  })
  const opened = window.open(url, '_blank')
  if (!opened) {
    window.location.href = url
  }
}

function handleOpenGame(target: LaunchGameOverrides) {
  const gameId = (target.gameId ?? '').trim()
  if (!gameId) return
  const missingReason = getMissingConfigReason(config)
  if (missingReason) {
    pendingLaunch.value = { ...target, gameId }
    settingsNotice.value = missingReason
    settingsOpen.value = true
    return
  }
  openGameInNewTab({ ...target, gameId })
}

function handleSaveSettings(draft: QuickStartConfig) {
  if (pendingLaunch.value) {
    const missingReason = getMissingConfigReason(draft)
    if (missingReason) {
      settingsNotice.value = missingReason
      return
    }
    Object.assign(config, draft)
    persistHomeConfig()
    const nextLaunch = pendingLaunch.value
    pendingLaunch.value = null
    settingsNotice.value = null
    settingsOpen.value = false
    openGameInNewTab(nextLaunch)
    return
  }
  Object.assign(config, draft)
  persistHomeConfig()
  settingsNotice.value = null
  settingsOpen.value = false
}

function handleResetConfig() {
  clearSessionConfigOverrides()
  Object.assign(config, envBase)
  hasOverrides.value = false
  settingsNotice.value = null
  resetVersion.value += 1
}

function handleCloseSettings() {
  pendingLaunch.value = null
  settingsNotice.value = null
  settingsOpen.value = false
}
</script>

<template>
  <div class="home-page">
    <header class="home-header">
      <div class="brand">
        <span class="brand-logo">SUD</span>
        <h1 class="brand-title">OpenPaaS QuickStart</h1>
        <span class="framework-pill">Vue 3</span>
      </div>

      <div class="header-actions">
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          @click="settingsOpen = true"
        >
          配置
        </button>
      </div>
    </header>

    <form
      class="quick-bar"
      @submit.prevent="
        handleOpenGame({ gameId: manualGameId, terminal: config.terminal })
      "
    >
      <input
        v-model="manualGameId"
        type="text"
        class="quick-input"
        placeholder="输入 Game ID 在新页面进入游戏"
        aria-label="Game ID"
      />

      <div class="segmented" role="group" aria-label="目标终端">
        <button
          type="button"
          :class="{ active: config.terminal === 2 }"
          @click="selectTerminal(2)"
        >
          Mobile (2)
        </button>
        <button
          type="button"
          :class="{ active: config.terminal === 1 }"
          @click="selectTerminal(1)"
        >
          Desktop (1)
        </button>
      </div>

      <button
        type="submit"
        class="btn btn-primary"
        :disabled="!manualGameId.trim()"
      >
        进入游戏
      </button>
    </form>

    <div class="section-bar">
      <h2>游戏列表</h2>
      <span class="section-meta">
        当前终端：{{ formatTerminalLabel(config.terminal) }} · 共
        {{ DEFAULT_WEB_GAMES.length }} 款
      </span>
    </div>

    <!--
      SUDOP.getGameList currently returns all platform games (including non-Web packages).
      Until the backend supports Web-only filtering, render the local web-games.json catalog.
    -->
    <div v-if="DEFAULT_WEB_GAMES.length === 0" class="empty-box">
      <p>暂无已配置的 Web 游戏</p>
      <span>
        可在 packages/quickstart-core/src/data/web-games.json 中添加游戏，或在上方直接输入 Game ID 启动。
      </span>
    </div>

    <div v-else class="game-grid">
      <button
        v-for="game in DEFAULT_WEB_GAMES"
        :key="game.game_id"
        type="button"
        class="game-item"
        @click="
          handleOpenGame({
            gameId: game.game_id,
            gameName: game.game_name,
            gameIconUrl: game.game_icon,
            terminal: config.terminal,
          })
        "
      >
        <img
          v-if="game.game_icon"
          class="game-cover"
          :src="game.game_icon"
          :alt="game.game_name"
        />
        <div v-else class="game-cover placeholder">
          {{ game.game_name.slice(0, 1) }}
        </div>
        <span class="game-name" :title="game.game_name">
          {{ game.game_name }}
        </span>
        <span class="section-meta">
          {{ findDirectGame(game.game_id, config.terminal) ? '直接加载' : '通过游戏签名加载' }}
        </span>
      </button>
    </div>

    <SettingsModal
      :open="settingsOpen"
      :config="config"
      :reset-version="resetVersion"
      :has-session-overrides="hasOverrides"
      :notice="settingsNotice"
      @clear-notice="settingsNotice = null"
      @save="handleSaveSettings"
      @reset-config="handleResetConfig"
      @close="handleCloseSettings"
    />
  </div>
</template>
