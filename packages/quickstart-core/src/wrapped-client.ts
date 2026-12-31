import type { SUDOPWrappedClient } from '@sudtech/op-sdk'
import { fetchUserProfile } from './auth-provider'
import type { QuickStartConfig } from './config'
import { createManagedImageWrapperClient } from './image-wrapper'

export interface QuickStartWrappedClientOptions {
  getConfig: () => QuickStartConfig
  onEvent?: (source: string, message: string) => void
}

export interface ManagedWrappedClient {
  client: SUDOPWrappedClient
  dispose(): void
}

/**
 * Web counterpart of Android's `QuickStartSUDOPWrappedClient`.
 * Returns both the `SUDOPWrappedClient` and a `dispose()` cleanup hook for
 * Blob URLs and image preview overlays.
 */
export function createManagedQuickStartWrappedClient(
  options: QuickStartWrappedClientOptions,
): ManagedWrappedClient {
  const { getConfig, onEvent } = options
  const imageWrapper = createManagedImageWrapperClient({
    onAction(method, detail) {
      onEvent?.('Wrapper', `${method}(${detail})`)
    },
  })

  const client: SUDOPWrappedClient = {
    onGetLegacyUserIdentity({ gameId }) {
      const legacyId = getConfig().legacyUserIdentity.trim()
      onEvent?.(
        'Wrapper',
        `onGetLegacyUserIdentity(gameId=${gameId}) -> ${legacyId ? 'mapped' : '{}'}`,
      )
      return legacyId ? { userIdentity: legacyId } : {}
    },

    onGetUserInfo({ gameId }) {
      const config = getConfig()
      const userInfo = {
        nickname: config.nickname.trim() || 'Player',
        avatar: config.avatar.trim(),
      }
      onEvent?.(
        'Wrapper',
        `onGetUserInfo(gameId=${gameId}) -> ${userInfo.nickname}`,
      )
      return userInfo
    },

    async onGetUserProfile({ gameId, encrypted_data }) {
      if (!encrypted_data) {
        throw new Error('Missing encrypted_data from SDK session')
      }
      onEvent?.('Wrapper', `onGetUserProfile(gameId=${gameId})`)
      return fetchUserProfile(getConfig(), encrypted_data)
    },

    ...imageWrapper.client,
  }

  return {
    client,
    dispose: imageWrapper.dispose,
  }
}

export function createQuickStartWrappedClient(
  options: QuickStartWrappedClientOptions,
): SUDOPWrappedClient {
  return createManagedQuickStartWrappedClient(options).client
}
