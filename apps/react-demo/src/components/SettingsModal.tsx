import {
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { useEffect, useState } from 'react'

interface SettingsModalProps {
  open: boolean
  config: QuickStartConfig
  resetVersion?: number
  sdkInitialized?: boolean
  hasSessionOverrides?: boolean
  notice?: string | null
  onClearNotice?: () => void
  onSave: (draft: QuickStartConfig) => void
  onResetConfig?: () => void
  onDisposeSDK?: () => void
  onClose: () => void
}

export function SettingsModal({
  open,
  config,
  resetVersion = 0,
  sdkInitialized = false,
  hasSessionOverrides = false,
  notice,
  onClearNotice,
  onSave,
  onResetConfig,
  onDisposeSDK,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<QuickStartConfig>(() => ({ ...config }))
  const [syncedState, setSyncedState] = useState({ open, resetVersion })

  // Sync local draft synchronously during render when the dialog opens or defaults are
  // explicitly restored, avoiding any first-frame flash of discarded edits.
  if (syncedState.open !== open || syncedState.resetVersion !== resetVersion) {
    setSyncedState({ open, resetVersion })
    if (open) {
      setDraft({ ...config })
    }
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : '-'

  const updateDraft = (patch: Partial<QuickStartConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
    if (notice) onClearNotice?.()
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="SDK 接入配置"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h3>接入配置</h3>
          <span className="modal-hint mono">包名: {hostname}</span>
        </div>

        <p className="modal-hint">
          可在 .env.local 预设参数，或在此临时填写联调。Web 包名需在控制台配置为当前域名。
        </p>

        {notice && (
          <div className="modal-notice" role="alert">
            {notice}
          </div>
        )}

        <form
          className="modal-form"
          onSubmit={(e) => {
            e.preventDefault()
            const normalized: QuickStartConfig =
              draft.authMode === 'endpoint'
                ? {
                    ...draft,
                    userSignatureUrl:
                      draft.userSignatureUrl.trim() ||
                      DEFAULT_DEMO_USER_SIGNATURE_URL,
                    userProfileUrl:
                      draft.userProfileUrl.trim() ||
                      DEFAULT_DEMO_USER_PROFILE_URL,
                  }
                : { ...draft }
            onSave(normalized)
          }}
        >
          <label className="field">
            <span>App ID</span>
            <input
              type="text"
              value={draft.appId}
              disabled={sdkInitialized}
              placeholder="YOUR_APP_ID"
              onChange={(e) => updateDraft({ appId: e.target.value })}
            />
          </label>

          <label className="field">
            <span>App Key</span>
            <input
              type="password"
              value={draft.appKey}
              disabled={sdkInitialized}
              placeholder="YOUR_APP_KEY"
              onChange={(e) => updateDraft({ appKey: e.target.value })}
            />
          </label>

          <div className="field">
            <span>用户签名来源 (userSignature)</span>
            <div className="segmented">
              <button
                type="button"
                className={draft.authMode === 'endpoint' ? 'active' : ''}
                onClick={() =>
                  updateDraft({
                    authMode: 'endpoint',
                    userSignatureUrl:
                      draft.userSignatureUrl.trim() ||
                      DEFAULT_DEMO_USER_SIGNATURE_URL,
                    userProfileUrl:
                      draft.userProfileUrl.trim() ||
                      DEFAULT_DEMO_USER_PROFILE_URL,
                  })
                }
              >
                宿主后端接口
              </button>
              <button
                type="button"
                className={draft.authMode === 'manual' ? 'active' : ''}
                onClick={() => updateDraft({ authMode: 'manual' })}
              >
                手动粘贴
              </button>
            </div>
          </div>

          {draft.authMode === 'manual' ? (
            <label className="field">
              <span>userSignature</span>
              <textarea
                rows={3}
                value={draft.userSignature}
                placeholder="粘贴宿主服务端签发的 userSignature"
                onChange={(e) => updateDraft({ userSignature: e.target.value })}
              />
            </label>
          ) : (
            <>
              <label className="field">
                <span>签名接口 URL（留空默认官方演示后端）</span>
                <input
                  type="url"
                  value={draft.userSignatureUrl}
                  placeholder={DEFAULT_DEMO_USER_SIGNATURE_URL}
                  onChange={(e) =>
                    updateDraft({ userSignatureUrl: e.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>敏感资料接口 URL（留空默认官方演示后端）</span>
                <input
                  type="url"
                  value={draft.userProfileUrl}
                  placeholder={DEFAULT_DEMO_USER_PROFILE_URL}
                  onChange={(e) =>
                    updateDraft({ userProfileUrl: e.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>User ID</span>
                <input
                  type="text"
                  value={draft.userId}
                  placeholder="demo-user-001"
                  onChange={(e) => updateDraft({ userId: e.target.value })}
                />
              </label>
            </>
          )}

          <label className="field">
            <span>业务参数 query（可选）</span>
            <input
              type="text"
              value={draft.query}
              placeholder="source=lobby"
              onChange={(e) => updateDraft({ query: e.target.value })}
            />
          </label>

          <label className="field">
            <span>服务区域 zoneId（可选）</span>
            <input
              type="text"
              value={draft.zoneId}
              placeholder="cn / sea"
              onChange={(e) => updateDraft({ zoneId: e.target.value })}
            />
          </label>

          <div className="modal-footer">
            {sdkInitialized && onDisposeSDK && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onDisposeSDK}
              >
                重置 SDK
              </button>
            )}
            {!sdkInitialized && hasSessionOverrides && onResetConfig && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onResetConfig}
              >
                恢复默认
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
            >
              关闭
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
