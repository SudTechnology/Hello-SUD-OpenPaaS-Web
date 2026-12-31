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
import { useCallback, useEffect, useRef, useState } from 'react'

export function useQuickStart(
  initialOverrides?: Partial<QuickStartConfig>,
  initialGameId?: string,
) {
  const envBaseRef = useRef<QuickStartConfig | null>(null)
  if (!envBaseRef.current) {
    envBaseRef.current = createBaseConfigFromEnv(
      import.meta.env as Record<string, string | undefined>,
    )
  }

  const initialConfigRef = useRef<QuickStartConfig | null>(null)
  if (!initialConfigRef.current) {
    const merged = createConfigFromEnv(
      import.meta.env as Record<string, string | undefined>,
    )
    initialConfigRef.current = initialOverrides
      ? { ...merged, ...initialOverrides }
      : merged
  }

  const controllerRef = useRef<QuickStartGameController | null>(null)
  if (!controllerRef.current) {
    // Constructor is pure (no global SDK side effects), safe under React StrictMode.
    controllerRef.current = new QuickStartGameController({
      framework: 'React',
      initialConfig: initialConfigRef.current,
      initialGameId,
    })
  }

  const [config, setConfig] = useState<QuickStartConfig>(
    initialConfigRef.current,
  )
  const configRef = useRef<QuickStartConfig>(initialConfigRef.current)
  const [state, setState] = useState<QuickStartState>(() =>
    controllerRef.current!.getState(),
  )

  useEffect(() => {
    const controller = controllerRef.current!
    controller.mount()
    const unsubscribe = controller.subscribe((next) => setState(next))
    setState(controller.getState())
    return () => {
      unsubscribe()
      controller.unmount()
    }
  }, [])

  const updateConfig = useCallback((patch: Partial<QuickStartConfig>) => {
    const next = { ...configRef.current, ...patch }
    configRef.current = next
    controllerRef.current?.updateConfig(patch)
    setConfig(next)
  }, [])

  const persistConfig = useCallback(() => {
    if (!envBaseRef.current) return
    saveSessionConfigDiff(envBaseRef.current, configRef.current)
  }, [])

  const resetConfig = useCallback(() => {
    clearSessionConfigOverrides()
    const base = envBaseRef.current!
    const next = initialOverrides ? { ...base, ...initialOverrides } : { ...base }
    configRef.current = next
    controllerRef.current?.updateConfig(next)
    controllerRef.current?.clearError()
    setConfig(next)
  }, [initialOverrides])

  const initSDK = useCallback(async () => {
    try {
      await controllerRef.current?.initSDK()
      return true
    } catch {
      // Error is recorded in controller state for UI display.
      return false
    }
  }, [])

  const authenticate = useCallback(async () => {
    try {
      await controllerRef.current?.authenticate()
      return true
    } catch {
      // Error is recorded in controller state.
      return false
    }
  }, [])

  const fetchGameList = useCallback(
    async (pageNo?: number, pageSize?: number) => {
      try {
        await controllerRef.current?.fetchGameList(pageNo, pageSize)
      } catch {
        // Error is recorded in controller state.
      }
    },
    [],
  )

  const inspectSignature = useCallback(async (gameId: string) => {
    try {
      await controllerRef.current?.inspectGameSignature(gameId)
    } catch {
      // Error is recorded in controller state.
    }
  }, [])

  const enterGame = useCallback(
    async (container: HTMLElement, overrides: LaunchGameOverrides) => {
      try {
        await controllerRef.current?.enterGame(container, overrides)
        return true
      } catch {
        // Error is recorded in controller state.
        return false
      }
    },
    [],
  )

  const leaveGame = useCallback(() => {
    controllerRef.current?.leaveGame()
  }, [])

  const recoverSession = useCallback(async () => {
    try {
      await controllerRef.current?.recoverSession()
      return true
    } catch {
      // Error is recorded in controller state.
      return false
    }
  }, [])

  const disposeSDK = useCallback(() => {
    controllerRef.current?.disposeSDK()
  }, [])

  const toggleConsoleLog = useCallback((enabled: boolean) => {
    controllerRef.current?.setConsoleLogEnabled(enabled)
  }, [])

  const refreshSdkLogs = useCallback(async () => {
    await controllerRef.current?.refreshSdkLogs()
  }, [])

  const clearEvents = useCallback(() => {
    controllerRef.current?.clearEvents()
  }, [])

  const reportNotice = useCallback(
    (level: ControllerEvent['level'], source: string, message: string) => {
      controllerRef.current?.reportNotice(level, source, message)
    },
    [],
  )

  const getCurrentIframe = useCallback(
    () => controllerRef.current?.getCurrentIframe() ?? null,
    [],
  )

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
