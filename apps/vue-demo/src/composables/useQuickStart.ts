import {
  clearSessionConfigOverrides,
  type ControllerEvent,
  createBaseConfigFromEnv,
  createConfigFromEnv,
  type LaunchGameOverrides,
  type QuickStartConfig,
  QuickStartGameController,
  type QuickStartState,
  saveSessionConfigDiff,
} from '@hello-sud/quickstart-core'
import { onBeforeUnmount, onMounted, reactive, shallowRef } from 'vue'

export function useQuickStart(
  initialOverrides?: Partial<QuickStartConfig>,
  initialGameId?: string,
) {
  const envBase = createBaseConfigFromEnv(
    import.meta.env as Record<string, string | undefined>,
  )
  const merged = createConfigFromEnv(
    import.meta.env as Record<string, string | undefined>,
  )
  const initialConfig: QuickStartConfig = initialOverrides
    ? { ...merged, ...initialOverrides }
    : merged

  const config = reactive<QuickStartConfig>({ ...initialConfig })
  const controller = new QuickStartGameController({
    framework: 'Vue 3',
    initialConfig,
    initialGameId,
  })
  const state = shallowRef<QuickStartState>(controller.getState())

  const unsubscribe = controller.subscribe((next) => {
    state.value = next
  })

  onMounted(() => {
    controller.mount()
  })

  onBeforeUnmount(() => {
    unsubscribe()
    controller.unmount()
  })

  function updateConfig(patch: Partial<QuickStartConfig>) {
    Object.assign(config, patch)
    controller.updateConfig({ ...config })
  }

  function persistConfig() {
    saveSessionConfigDiff(envBase, { ...config })
  }

  function resetConfig() {
    clearSessionConfigOverrides()
    const next: QuickStartConfig = initialOverrides
      ? { ...envBase, ...initialOverrides }
      : { ...envBase }
    Object.assign(config, next)
    controller.updateConfig(next)
    controller.clearError()
  }

  async function initSDK() {
    try {
      await controller.initSDK({ ...config })
      return true
    } catch {
      // Error is recorded in controller state for UI display.
      return false
    }
  }

  async function authenticate() {
    try {
      await controller.authenticate({ ...config })
      return true
    } catch {
      // Error is recorded in controller state.
      return false
    }
  }

  async function fetchGameList(pageNo?: number, pageSize?: number) {
    try {
      await controller.fetchGameList(pageNo, pageSize)
    } catch {
      // Error is recorded in controller state.
    }
  }

  async function inspectSignature(gameId: string) {
    try {
      await controller.inspectGameSignature(gameId)
    } catch {
      // Error is recorded in controller state.
    }
  }

  async function enterGame(
    container: HTMLElement,
    overrides: LaunchGameOverrides,
  ) {
    try {
      controller.updateConfig({ ...config })
      await controller.enterGame(container, overrides)
      return true
    } catch {
      // Error is recorded in controller state.
      return false
    }
  }

  function leaveGame() {
    controller.leaveGame()
  }

  async function recoverSession() {
    try {
      await controller.recoverSession({ ...config })
      return true
    } catch {
      // Error is recorded in controller state.
      return false
    }
  }

  function disposeSDK() {
    controller.disposeSDK()
  }

  function toggleConsoleLog(enabled: boolean) {
    controller.setConsoleLogEnabled(enabled)
  }

  async function refreshSdkLogs() {
    await controller.refreshSdkLogs()
  }

  function clearEvents() {
    controller.clearEvents()
  }

  function reportNotice(
    level: ControllerEvent['level'],
    source: string,
    message: string,
  ) {
    controller.reportNotice(level, source, message)
  }

  function getCurrentIframe() {
    return controller.getCurrentIframe()
  }

  return {
    config,
    state,
    updateConfig,
    persistConfig,
    resetConfig,
    initSDK,
    authenticate,
    fetchGameList,
    inspectSignature,
    enterGame,
    leaveGame,
    recoverSession,
    disposeSDK,
    toggleConsoleLog,
    refreshSdkLogs,
    clearEvents,
    reportNotice,
    getCurrentIframe,
  }
}
