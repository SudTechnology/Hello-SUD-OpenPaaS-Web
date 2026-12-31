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
import { useCallback, useRef, useState } from 'react'
import { SettingsModal } from './components/SettingsModal'

export default function App() {
  const envBaseRef = useRef<QuickStartConfig | null>(null)
  if (!envBaseRef.current) {
    envBaseRef.current = createBaseConfigFromEnv(
      import.meta.env as Record<string, string | undefined>,
    )
  }

  const [config, setConfig] = useState<QuickStartConfig>(() =>
    createConfigFromEnv(import.meta.env as Record<string, string | undefined>),
  )
  const [hasOverrides, setHasOverrides] = useState(() =>
    hasSessionConfigOverrides(),
  )
  const [resetVersion, setResetVersion] = useState(0)

  const defaultGameId =
    (import.meta.env.VITE_SUD_DEFAULT_GAME_ID as string | undefined) ?? ''

  const [manualGameId, setManualGameId] = useState(defaultGameId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null)
  const [pendingLaunch, setPendingLaunch] =
    useState<LaunchGameOverrides | null>(null)

  const openGameInNewTab = useCallback(
    (target: LaunchGameOverrides, currentConfig: QuickStartConfig) => {
      const gameId = (target.gameId ?? '').trim()
      if (!gameId) return
      saveSessionConfigDiff(envBaseRef.current!, currentConfig)
      setHasOverrides(hasSessionConfigOverrides())
      const url = buildGamePageUrl({
        gameId,
        terminal: target.terminal ?? currentConfig.terminal,
        zoneId: target.zoneId ?? currentConfig.zoneId,
        query: target.query ?? currentConfig.query,
      })
      const opened = window.open(url, '_blank')
      if (!opened) {
        window.location.href = url
      }
    },
    [],
  )

  const handleOpenGame = useCallback(
    (target: LaunchGameOverrides) => {
      const gameId = (target.gameId ?? '').trim()
      if (!gameId) return
      const missingReason = getMissingConfigReason(config)
      if (missingReason) {
        setPendingLaunch({ ...target, gameId })
        setSettingsNotice(missingReason)
        setSettingsOpen(true)
        return
      }
      openGameInNewTab({ ...target, gameId }, config)
    },
    [config, openGameInNewTab],
  )

  const handleSaveSettings = useCallback(
    (draft: QuickStartConfig) => {
      if (pendingLaunch) {
        const missingReason = getMissingConfigReason(draft)
        if (missingReason) {
          setSettingsNotice(missingReason)
          return
        }
        setConfig(draft)
        saveSessionConfigDiff(envBaseRef.current!, draft)
        setHasOverrides(hasSessionConfigOverrides())
        const nextLaunch = pendingLaunch
        setPendingLaunch(null)
        setSettingsNotice(null)
        setSettingsOpen(false)
        openGameInNewTab(nextLaunch, draft)
        return
      }
      setConfig(draft)
      saveSessionConfigDiff(envBaseRef.current!, draft)
      setHasOverrides(hasSessionConfigOverrides())
      setSettingsNotice(null)
      setSettingsOpen(false)
    },
    [openGameInNewTab, pendingLaunch],
  )

  const handleResetConfig = useCallback(() => {
    clearSessionConfigOverrides()
    setConfig({ ...envBaseRef.current! })
    setHasOverrides(false)
    setSettingsNotice(null)
    setResetVersion((n) => n + 1)
  }, [])

  const handleCloseSettings = useCallback(() => {
    setPendingLaunch(null)
    setSettingsNotice(null)
    setSettingsOpen(false)
  }, [])

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="brand">
          <span className="brand-logo">SUD</span>
          <h1 className="brand-title">OpenPaaS QuickStart</h1>
          <span className="framework-pill">React</span>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            配置
          </button>
        </div>
      </header>

      <form
        className="quick-bar"
        onSubmit={(e) => {
          e.preventDefault()
          handleOpenGame({ gameId: manualGameId, terminal: config.terminal })
        }}
      >
        <input
          type="text"
          className="quick-input"
          value={manualGameId}
          placeholder="输入 Game ID 在新页面进入游戏"
          aria-label="Game ID"
          onChange={(e) => setManualGameId(e.target.value)}
        />

        <div className="segmented" role="group" aria-label="目标终端">
          <button
            type="button"
            className={config.terminal === 2 ? 'active' : ''}
            onClick={() => {
              const next = { ...config, terminal: 2 as const }
              setConfig(next)
              saveSessionConfigDiff(envBaseRef.current!, next)
              setHasOverrides(hasSessionConfigOverrides())
            }}
          >
            Mobile (2)
          </button>
          <button
            type="button"
            className={config.terminal === 1 ? 'active' : ''}
            onClick={() => {
              const next = { ...config, terminal: 1 as const }
              setConfig(next)
              saveSessionConfigDiff(envBaseRef.current!, next)
              setHasOverrides(hasSessionConfigOverrides())
            }}
          >
            Desktop (1)
          </button>
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={!manualGameId.trim()}
        >
          进入游戏
        </button>
      </form>

      <div className="section-bar">
        <h2>游戏列表</h2>
        <span className="section-meta">
          当前终端：{formatTerminalLabel(config.terminal)} · 共{' '}
          {DEFAULT_WEB_GAMES.length} 款
        </span>
      </div>

      {/*
        SUDOP.getGameList currently returns all platform games (including non-Web packages).
        Until the backend supports Web-only filtering, render the local web-games.json catalog.
      */}
      {DEFAULT_WEB_GAMES.length === 0 ? (
        <div className="empty-box">
          <p>暂无已配置的 Web 游戏</p>
          <span>
            可在 packages/quickstart-core/src/data/web-games.json 中添加游戏，或在上方直接输入 Game ID 启动。
          </span>
        </div>
      ) : (
        <div className="game-grid">
          {DEFAULT_WEB_GAMES.map((game) => (
            <button
              key={game.game_id}
              type="button"
              className="game-item"
              onClick={() =>
                handleOpenGame({
                  gameId: game.game_id,
                  gameName: game.game_name,
                  gameIconUrl: game.game_icon,
                  terminal: config.terminal,
                })
              }
            >
              {game.game_icon ? (
                <img
                  className="game-cover"
                  src={game.game_icon}
                  alt={game.game_name}
                />
              ) : (
                <div className="game-cover placeholder">
                  {game.game_name.slice(0, 1)}
                </div>
              )}
              <span className="game-name" title={game.game_name}>
                {game.game_name}
              </span>
              <span className="section-meta">
                {findDirectGame(game.game_id, config.terminal) ? '直接加载' : '通过游戏签名加载'}
              </span>
            </button>
          ))}
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        config={config}
        resetVersion={resetVersion}
        hasSessionOverrides={hasOverrides}
        notice={settingsNotice}
        onClearNotice={() => setSettingsNotice(null)}
        onSave={handleSaveSettings}
        onResetConfig={handleResetConfig}
        onClose={handleCloseSettings}
      />
    </div>
  )
}
