import {
  DEFAULT_WEB_GAMES,
  formatTerminalLabel,
  getMissingConfigReason,
  hasSessionConfigOverrides,
  type LaunchGameOverrides,
  parseGamePageParams,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SettingsModal } from './components/SettingsModal'
import { useQuickStart } from './hooks/useQuickStart'

function buildAuthSnapshot(config: QuickStartConfig): string {
  return JSON.stringify([
    config.authMode,
    config.userSignature.trim(),
    config.userSignatureUrl.trim(),
    config.userId.trim(),
  ])
}

function buildLaunchSnapshot(config: QuickStartConfig): string {
  return JSON.stringify([config.zoneId.trim(), config.query.trim()])
}

export default function GamePage() {
  const parsed = useMemo(() => parseGamePageParams(window.location.search), [])
  const urlOverrides = useMemo<Partial<QuickStartConfig>>(() => {
    const patch: Partial<QuickStartConfig> = {}
    if (parsed.terminal !== undefined) patch.terminal = parsed.terminal
    if (parsed.zoneId !== undefined) patch.zoneId = parsed.zoneId
    if (parsed.query !== undefined) patch.query = parsed.query
    return patch
  }, [parsed.query, parsed.terminal, parsed.zoneId])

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

  const catalogGame = useMemo(
    () => DEFAULT_WEB_GAMES.find((item) => item.game_id === parsed.gameId),
    [parsed.gameId],
  )
  const [terminal] = useState(() => parsed.terminal ?? config.terminal)
  const gameName = catalogGame?.game_name ?? parsed.gameId

  const launchTarget = useMemo<LaunchGameOverrides>(
    () => ({
      gameId: parsed.gameId,
      gameName: catalogGame?.game_name,
      gameIconUrl: catalogGame?.game_icon,
      terminal,
    }),
    [catalogGame, parsed.gameId, terminal],
  )

  const containerRef = useRef<HTMLDivElement | null>(null)
  const configRef = useRef(config)
  configRef.current = config
  const stateRef = useRef(state)
  stateRef.current = state

  // Track snapshots ONLY after auth / launch actually succeeds so a failed re-auth
  // never tricks a subsequent Retry / Save into reusing the old account session.
  const lastAuthedSnapshotRef = useRef<string | null>(null)
  const lastLaunchSnapshotRef = useRef<string | null>(null)
  const launchSeqRef = useRef(0)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [resetVersion, setResetVersion] = useState(0)
  const [hasOverrides, setHasOverrides] = useState(() =>
    hasSessionConfigOverrides(),
  )

  const missingConfigReason = getMissingConfigReason(config)
  const sdkInitialized = state.sdkStatus !== 'idle'
  const canLaunch = Boolean(parsed.gameId) && !missingConfigReason

  const launchGame = useCallback(
    async (options: { reauthenticate?: boolean } = {}) => {
      const container = containerRef.current
      if (!container || !parsed.gameId) return
      const current = configRef.current
      if (getMissingConfigReason(current)) return

      const liveState = stateRef.current
      const seq = ++launchSeqRef.current
      const nextAuth = buildAuthSnapshot(current)
      const nextLaunch = buildLaunchSnapshot(current)
      const isActive =
        liveState.sdkStatus === 'starting' || liveState.sdkStatus === 'running'
      const isAuthed = liveState.sdkStatus === 'authenticated' || isActive

      if (liveState.sessionNeedsReset) {
        const recovered = await recoverSession()
        if (!recovered || seq !== launchSeqRef.current) return
        lastAuthedSnapshotRef.current = nextAuth
      } else {
        const needsAuth =
          !isAuthed ||
          Boolean(options.reauthenticate) ||
          lastAuthedSnapshotRef.current !== nextAuth
        if (needsAuth) {
          if (isActive) leaveGame()
          const authed = await authenticate()
          if (!authed || seq !== launchSeqRef.current) return
          lastAuthedSnapshotRef.current = nextAuth
        }
      }

      if (seq !== launchSeqRef.current) return
      lastLaunchSnapshotRef.current = nextLaunch
      await enterGame(container, launchTarget)
    },
    [
      authenticate,
      enterGame,
      launchTarget,
      leaveGame,
      parsed.gameId,
      recoverSession,
    ],
  )

  useEffect(() => {
    if (gameName) {
      document.title = `${gameName} | OpenPaaS QuickStart`
    }
  }, [gameName])

  useEffect(() => {
    const onPageHide = (event: PageTransitionEvent) => {
      if (event.persisted) return
      disposeSDK()
    }
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [disposeSDK])

  // Auto-launch once on initial mount when gameId & credentials are ready.
  useEffect(() => {
    if (parsed.gameId && !getMissingConfigReason(configRef.current)) {
      void launchGame()
    }
    return () => {
      leaveGame()
    }
  }, [launchGame, leaveGame, parsed.gameId])

  useEffect(() => {
    if (!confirmExit) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmExit(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmExit])

  const exitToHome = useCallback(() => {
    disposeSDK()
    if (window.opener && !window.opener.closed) {
      window.close()
    }
    window.location.href = './'
  }, [disposeSDK])

  const handleBackClick = useCallback(() => {
    if (state.sdkStatus === 'running' || state.sdkStatus === 'starting') {
      setConfirmExit(true)
      return
    }
    exitToHome()
  }, [exitToHome, state.sdkStatus])

  const handleSaveSettings = useCallback(
    (draft: QuickStartConfig) => {
      const reason = getMissingConfigReason(draft)
      if (reason) {
        setSettingsNotice(reason)
        return
      }
      updateConfig(draft)
      configRef.current = draft
      persistConfig()
      setHasOverrides(hasSessionConfigOverrides())
      setSettingsNotice(null)
      setSettingsOpen(false)

      const liveState = stateRef.current
      const nextAuth = buildAuthSnapshot(draft)
      const nextLaunch = buildLaunchSnapshot(draft)
      const isActive =
        liveState.sdkStatus === 'running' || liveState.sdkStatus === 'starting'
      const authChanged = lastAuthedSnapshotRef.current !== nextAuth
      const launchChanged = lastLaunchSnapshotRef.current !== nextLaunch

      if (
        !isActive ||
        liveState.sessionNeedsReset ||
        authChanged ||
        launchChanged
      ) {
        void launchGame({ reauthenticate: isActive && authChanged })
      }
    },
    [launchGame, persistConfig, updateConfig],
  )

  const handleDisposeSDK = useCallback(() => {
    launchSeqRef.current += 1
    lastAuthedSnapshotRef.current = null
    lastLaunchSnapshotRef.current = null
    disposeSDK()
  }, [disposeSDK])

  const handleResetConfig = useCallback(() => {
    resetConfig()
    setHasOverrides(false)
    setSettingsNotice(null)
    setResetVersion((n) => n + 1)
  }, [resetConfig])

  const isLoading =
    canLaunch &&
    !state.lastError &&
    (state.sdkStatus === 'initializing' ||
      state.sdkStatus === 'authenticating' ||
      state.sdkStatus === 'starting')

  const loadingText =
    state.sdkStatus === 'initializing'
      ? '正在初始化 SDK…'
      : state.sdkStatus === 'authenticating'
        ? '正在验证用户身份…'
        : '正在启动游戏…'

  const renderOverlay = () => {
    if (!parsed.gameId) {
      return (
        <div className="player-status is-interactive" role="alert">
          <p className="player-status-title">未指定游戏 ID</p>
          <p className="player-status-hint">
            请从首页选择游戏进入，或在 URL 中传入 ?id=GAME_ID。
          </p>
          <div className="player-status-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={exitToHome}
            >
              返回首页
            </button>
          </div>
        </div>
      )
    }

    if (missingConfigReason && state.sdkStatus === 'idle') {
      return (
        <div className="player-status is-interactive" role="alert">
          <p className="player-status-title">缺少 SDK 接入配置</p>
          <p className="player-status-hint">{missingConfigReason}</p>
          <div className="player-status-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setSettingsNotice(missingConfigReason)
                setSettingsOpen(true)
              }}
            >
              配置 App ID 与签名
            </button>
          </div>
        </div>
      )
    }

    if (isLoading) {
      return (
        <div className="player-status" role="status" aria-live="polite">
          <span className="player-spinner" aria-hidden="true" />
          <p className="player-status-title">{loadingText}</p>
        </div>
      )
    }

    if (state.lastError) {
      return (
        <div className="player-status is-interactive" role="alert">
          <p className="player-status-title">
            {state.lastError.code !== undefined
              ? `[${state.lastError.code}] `
              : ''}
            {state.lastError.message}
          </p>
          <p className="player-status-hint">{state.lastError.hint}</p>
          <div className="player-status-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void launchGame()}
            >
              {state.sessionNeedsReset ? '重建会话' : '重试'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSettingsOpen(true)}
            >
              检查配置
            </button>
          </div>
        </div>
      )
    }

    if (state.sdkStatus === 'idle') {
      return (
        <div className="player-status is-interactive">
          <p className="player-status-title">游戏未启动</p>
          <p className="player-status-hint">
            SDK 当前处于未初始化状态，可重新启动游戏或修改接入配置。
          </p>
          <div className="player-status-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void launchGame()}
            >
              启动游戏
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSettingsOpen(true)}
            >
              配置
            </button>
          </div>
        </div>
      )
    }

    return null
  }

  return (
    <main className="player-page">
      <button
        type="button"
        className="player-back"
        onClick={handleBackClick}
        aria-label="返回游戏列表"
      >
        ← 返回列表
      </button>

      <div className="player-toolbar">
        <span className="player-badge">
          <strong>{gameName || '未指定游戏'}</strong>
          <span>· {formatTerminalLabel(terminal)}</span>
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setSettingsOpen(true)}
        >
          配置
        </button>
      </div>

      <section
        className={`player-stage ${terminal === 1 ? 'is-landscape' : 'is-portrait'}`}
        aria-label="游戏画面"
      >
        <div ref={containerRef} id="game-container" className="game-stage" />
        {renderOverlay()}
      </section>

      {confirmExit && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="确认退出游戏"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmExit(false)
          }}
        >
          <div className="modal-card modal-confirm">
            <h3>确定要退出游戏吗？</h3>
            <p className="modal-hint">
              退出后将销毁当前游戏并关闭或返回列表页。
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmExit(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setConfirmExit(false)
                  exitToHome()
                }}
              >
                确认退出
              </button>
            </div>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        config={config}
        resetVersion={resetVersion}
        sdkInitialized={sdkInitialized}
        hasSessionOverrides={hasOverrides}
        notice={settingsNotice}
        onClearNotice={() => setSettingsNotice(null)}
        onSave={handleSaveSettings}
        onResetConfig={handleResetConfig}
        onDisposeSDK={handleDisposeSDK}
        onClose={() => {
          setSettingsNotice(null)
          setSettingsOpen(false)
        }}
      />
    </main>
  )
}
