import {
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { useEffect, useState } from 'react'
import { useLocale } from '../hooks/useLocale'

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
  const { t } = useLocale()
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
      aria-label={t('settingsModalAria')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h3>{t('settingsTitle')}</h3>
          <span className="modal-hint mono">
            {t('packageNameLabel', { hostname })}
          </span>
        </div>

        <p className="modal-hint">{t('settingsIntro')}</p>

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
            <span>{t('appIdLabel')}</span>
            <input
              type="text"
              value={draft.appId}
              disabled={sdkInitialized}
              placeholder="YOUR_APP_ID"
              onChange={(e) => updateDraft({ appId: e.target.value })}
            />
          </label>

          <label className="field">
            <span>{t('appKeyLabel')}</span>
            <input
              type="password"
              value={draft.appKey}
              disabled={sdkInitialized}
              placeholder="YOUR_APP_KEY"
              onChange={(e) => updateDraft({ appKey: e.target.value })}
            />
          </label>

          <div className="field">
            <span>{t('authSourceLabel')}</span>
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
                {t('authModeEndpoint')}
              </button>
              <button
                type="button"
                className={draft.authMode === 'manual' ? 'active' : ''}
                onClick={() => updateDraft({ authMode: 'manual' })}
              >
                {t('authModeManual')}
              </button>
            </div>
          </div>

          {draft.authMode === 'manual' ? (
            <label className="field">
              <span>{t('userSignatureLabel')}</span>
              <textarea
                rows={3}
                value={draft.userSignature}
                placeholder={t('userSignaturePlaceholder')}
                onChange={(e) => updateDraft({ userSignature: e.target.value })}
              />
            </label>
          ) : (
            <>
              <label className="field">
                <span>{t('signatureUrlLabel')}</span>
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
                <span>{t('profileUrlLabel')}</span>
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
                <span>{t('userIdLabel')}</span>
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
            <span>{t('queryLabel')}</span>
            <input
              type="text"
              value={draft.query}
              placeholder="source=lobby"
              onChange={(e) => updateDraft({ query: e.target.value })}
            />
          </label>

          <label className="field">
            <span>{t('zoneIdLabel')}</span>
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
                {t('resetSdk')}
              </button>
            )}
            {!sdkInitialized && hasSessionOverrides && onResetConfig && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onResetConfig}
              >
                {t('restoreDefaults')}
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
            >
              {t('close')}
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              {t('save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
