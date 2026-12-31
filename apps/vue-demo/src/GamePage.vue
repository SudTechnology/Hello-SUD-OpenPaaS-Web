<script setup lang="ts">
import {
  DEFAULT_WEB_GAMES,
  formatTerminalLabel,
  getMissingConfigReason,
  hasSessionConfigOverrides,
  type LaunchGameOverrides,
  parseGamePageParams,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SettingsModal from './components/SettingsModal.vue'
import { useQuickStart } from './composables/useQuickStart'

function buildAuthSnapshot(cfg: QuickStartConfig): string {
  return JSON.stringify([
    cfg.authMode,
    cfg.userSignature.trim(),
    cfg.userSignatureUrl.trim(),
    cfg.userId.trim(),
  ])
}

function buildLaunchSnapshot(cfg: QuickStartConfig): string {
  return JSON.stringify([cfg.zoneId.trim(), cfg.query.trim()])
}

const parsed = parseGamePageParams(window.location.search)
const urlOverrides: Partial<QuickStartConfig> = {}
if (parsed.terminal !== undefined) urlOverrides.terminal = parsed.terminal
if (parsed.zoneId !== undefined) urlOverrides.zoneId = parsed.zoneId
if (parsed.query !== undefined) urlOverrides.query = parsed.query

const {
  config,
  state,
  updateConfig,
  persistConfig,
  resetConfig,
  authenticate,
  enterGame,
  leaveGame,
  recoverSession,
  disposeSDK,
} = useQuickStart(urlOverrides, parsed.gameId)

const catalogGame = DEFAULT_WEB_GAMES.find(
  (item) => item.game_id === parsed.gameId,
)
const terminal = parsed.terminal ?? config.terminal
const gameName = catalogGame?.game_name ?? parsed.gameId

const launchTarget: LaunchGameOverrides = {
  gameId: parsed.gameId,
  gameName: catalogGame?.game_name,
  gameIconUrl: catalogGame?.game_icon,
  terminal,
}

const containerEl = ref<HTMLDivElement | null>(null)
const settingsOpen = ref(false)
const settingsNotice = ref<string | null>(null)
const confirmExit = ref(false)
const resetVersion = ref(0)
const hasOverrides = ref(hasSessionConfigOverrides())

// Track snapshots ONLY after auth / launch actually succeeds so a failed re-auth
// never tricks a subsequent Retry / Save into reusing the old account session.
let lastAuthedSnapshot: string | null = null
let lastLaunchSnapshot: string | null = null
let launchSeq = 0

const missingConfigReason = computed(() => getMissingConfigReason(config))
const sdkInitialized = computed(() => state.value.sdkStatus !== 'idle')
const canLaunch = computed(
  () => Boolean(parsed.gameId) && !missingConfigReason.value,
)

const isLoading = computed(
  () =>
    canLaunch.value &&
    !state.value.lastError &&
    (state.value.sdkStatus === 'initializing' ||
      state.value.sdkStatus === 'authenticating' ||
      state.value.sdkStatus === 'starting'),
)

const loadingText = computed(() => {
  if (state.value.sdkStatus === 'initializing') return '正在初始化 SDK…'
  if (state.value.sdkStatus === 'authenticating') return '正在验证用户身份…'
  return '正在启动游戏…'
})

async function launchGame(options: { reauthenticate?: boolean } = {}) {
  if (!containerEl.value || !parsed.gameId) return
  if (getMissingConfigReason(config)) return

  const seq = ++launchSeq
  const nextAuth = buildAuthSnapshot(config)
  const nextLaunch = buildLaunchSnapshot(config)
  const isActive =
    state.value.sdkStatus === 'starting' || state.value.sdkStatus === 'running'
  const isAuthed = state.value.sdkStatus === 'authenticated' || isActive

  if (state.value.sessionNeedsReset) {
    const recovered = await recoverSession()
    if (!recovered || seq !== launchSeq) return
    lastAuthedSnapshot = nextAuth
  } else {
    const needsAuth =
      !isAuthed ||
      Boolean(options.reauthenticate) ||
      lastAuthedSnapshot !== nextAuth
    if (needsAuth) {
      if (isActive) leaveGame()
      const authed = await authenticate()
      if (!authed || seq !== launchSeq) return
      lastAuthedSnapshot = nextAuth
    }
  }

  if (seq !== launchSeq) return
  lastLaunchSnapshot = nextLaunch
  await enterGame(containerEl.value, launchTarget)
}

function onPageHide(event: PageTransitionEvent) {
  if (event.persisted) return
  disposeSDK()
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') confirmExit.value = false
}

watch(confirmExit, (isOpen) => {
  if (isOpen) {
    window.addEventListener('keydown', onKeyDown)
  } else {
    window.removeEventListener('keydown', onKeyDown)
  }
})

onMounted(() => {
  if (gameName) {
    document.title = `${gameName} | OpenPaaS QuickStart`
  }
  window.addEventListener('pagehide', onPageHide)
  if (parsed.gameId && !getMissingConfigReason(config)) {
    void launchGame()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('pagehide', onPageHide)
  window.removeEventListener('keydown', onKeyDown)
  leaveGame()
})

function exitToHome() {
  disposeSDK()
  if (window.opener && !window.opener.closed) {
    window.close()
  }
  window.location.href = './'
}

function handleBackClick() {
  if (
    state.value.sdkStatus === 'running' ||
    state.value.sdkStatus === 'starting'
  ) {
    confirmExit.value = true
    return
  }
  exitToHome()
}

function handleSaveSettings(draft: QuickStartConfig) {
  const reason = getMissingConfigReason(draft)
  if (reason) {
    settingsNotice.value = reason
    return
  }
  updateConfig(draft)
  persistConfig()
  hasOverrides.value = hasSessionConfigOverrides()
  settingsNotice.value = null
  settingsOpen.value = false

  const nextAuth = buildAuthSnapshot(draft)
  const nextLaunch = buildLaunchSnapshot(draft)
  const isActive =
    state.value.sdkStatus === 'running' || state.value.sdkStatus === 'starting'
  const authChanged = lastAuthedSnapshot !== nextAuth
  const launchChanged = lastLaunchSnapshot !== nextLaunch

  if (
    !isActive ||
    state.value.sessionNeedsReset ||
    authChanged ||
    launchChanged
  ) {
    void launchGame({ reauthenticate: isActive && authChanged })
  }
}

function handleDisposeSDK() {
  launchSeq += 1
  lastAuthedSnapshot = null
  lastLaunchSnapshot = null
  disposeSDK()
}

function handleResetConfig() {
  resetConfig()
  hasOverrides.value = false
  settingsNotice.value = null
  resetVersion.value += 1
}
</script>

<template>
  <main class="player-page">
    <button
      type="button"
      class="player-back"
      aria-label="返回游戏列表"
      @click="handleBackClick"
    >
      ← 返回列表
    </button>

    <div class="player-toolbar">
      <span class="player-badge">
        <strong>{{ gameName || '未指定游戏' }}</strong>
        <span>· {{ formatTerminalLabel(terminal) }}</span>
      </span>
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        @click="settingsOpen = true"
      >
        配置
      </button>
    </div>

    <section
      class="player-stage"
      :class="terminal === 1 ? 'is-landscape' : 'is-portrait'"
      aria-label="游戏画面"
    >
      <div ref="containerEl" id="game-container" class="game-stage" />

      <div
        v-if="!parsed.gameId"
        class="player-status is-interactive"
        role="alert"
      >
        <p class="player-status-title">未指定游戏 ID</p>
        <p class="player-status-hint">
          请从首页选择游戏进入，或在 URL 中传入 ?id=GAME_ID。
        </p>
        <div class="player-status-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="exitToHome"
          >
            返回首页
          </button>
        </div>
      </div>

      <div
        v-else-if="missingConfigReason && state.sdkStatus === 'idle'"
        class="player-status is-interactive"
        role="alert"
      >
        <p class="player-status-title">缺少 SDK 接入配置</p>
        <p class="player-status-hint">{{ missingConfigReason }}</p>
        <div class="player-status-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="
              () => {
                settingsNotice = missingConfigReason
                settingsOpen = true
              }
            "
          >
            配置 App ID 与签名
          </button>
        </div>
      </div>

      <div
        v-else-if="isLoading"
        class="player-status"
        role="status"
        aria-live="polite"
      >
        <span class="player-spinner" aria-hidden="true" />
        <p class="player-status-title">{{ loadingText }}</p>
      </div>

      <div
        v-else-if="state.lastError"
        class="player-status is-interactive"
        role="alert"
      >
        <p class="player-status-title">
          {{
            state.lastError.code !== undefined
              ? `[${state.lastError.code}] `
              : ''
          }}{{ state.lastError.message }}
        </p>
        <p class="player-status-hint">{{ state.lastError.hint }}</p>
        <div class="player-status-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="launchGame()"
          >
            {{ state.sessionNeedsReset ? '重建会话' : '重试' }}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            @click="settingsOpen = true"
          >
            检查配置
          </button>
        </div>
      </div>

      <div
        v-else-if="state.sdkStatus === 'idle'"
        class="player-status is-interactive"
      >
        <p class="player-status-title">游戏未启动</p>
        <p class="player-status-hint">
          SDK 当前处于未初始化状态，可重新启动游戏或修改接入配置。
        </p>
        <div class="player-status-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="launchGame()"
          >
            启动游戏
          </button>
          <button
            type="button"
            class="btn btn-sm"
            @click="settingsOpen = true"
          >
            配置
          </button>
        </div>
      </div>
    </section>

    <div
      v-if="confirmExit"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="确认退出游戏"
      @click.self="confirmExit = false"
    >
      <div class="modal-card modal-confirm">
        <h3>确定要退出游戏吗？</h3>
        <p class="modal-hint">
          退出后将销毁当前游戏并关闭或返回列表页。
        </p>
        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="confirmExit = false"
          >
            取消
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="
              () => {
                confirmExit = false
                exitToHome()
              }
            "
          >
            确认退出
          </button>
        </div>
      </div>
    </div>

    <SettingsModal
      :open="settingsOpen"
      :config="config"
      :reset-version="resetVersion"
      :sdk-initialized="sdkInitialized"
      :has-session-overrides="hasOverrides"
      :notice="settingsNotice"
      @clear-notice="settingsNotice = null"
      @save="handleSaveSettings"
      @reset-config="handleResetConfig"
      @dispose-sdk="handleDisposeSDK"
      @close="
        () => {
          settingsNotice = null
          settingsOpen = false
        }
      "
    />
  </main>
</template>
