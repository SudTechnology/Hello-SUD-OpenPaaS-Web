import type { UserProfileResult } from '@sudtech/op-sdk'
import {
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  type QuickStartConfig,
} from './config'

interface SignatureEndpointResponse {
  ret_code?: number
  ret_msg?: string
  user_signature?: string
  userSignature?: string
  data?: {
    user_signature?: string
    userSignature?: string
  }
}

interface ProfileEndpointResponse {
  ret_code?: number
  ret_msg?: string
  data?: {
    user_profile_data?: string | UserProfileResult
  }
  user_profile_data?: string | UserProfileResult
}

function assertHttpEndpoint(urlString: string, fieldName: string): string {
  const trimmed = urlString.trim()
  if (!trimmed) {
    throw new Error(`请先配置 ${fieldName}。`)
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`${fieldName} 不是合法的 URL。`)
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${fieldName} 仅支持 http 或 https 协议。`)
  }
  return parsed.href
}

/**
 * Retrieve a fresh `userSignature` for `SUDOP.auth({ userSignature })`.
 * Strictly respects `config.authMode` so hidden inputs are never used silently.
 *
 * TODO: Replace the fetch call below with your own host backend authentication API.
 * Never store your server-side signing secret in web frontend code.
 */
export async function resolveUserSignature(
  config: QuickStartConfig,
): Promise<string> {
  if (config.authMode === 'manual') {
    const manualSignature = config.userSignature.trim()
    if (!manualSignature) {
      throw new Error('当前为手动签名模式，请先粘贴宿主服务端生成的 userSignature。')
    }
    return manualSignature
  }

  const endpoint = assertHttpEndpoint(
    config.userSignatureUrl.trim() || DEFAULT_DEMO_USER_SIGNATURE_URL,
    '宿主后端签名接口 URL（userSignatureUrl）',
  )

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      app_id: config.appId.trim(),
      user_id: config.userId.trim(),
    }),
  })

  if (!response.ok) {
    throw new Error(`获取 userSignature 失败（HTTP ${response.status}）`)
  }

  const result = (await response.json()) as SignatureEndpointResponse
  const signature =
    result.data?.user_signature ??
    result.data?.userSignature ??
    result.user_signature ??
    result.userSignature

  if (!signature || !signature.trim()) {
    throw new Error(result.ret_msg || '后端接口未返回有效的 user_signature 字段')
  }

  return signature.trim()
}

/**
 * Optional host backend call used by `onGetUserProfile` when a game requests
 * encrypted user profile data.
 *
 * TODO: Replace with your own backend endpoint if your games invoke `sud.getUserProfile`.
 */
export async function fetchUserProfile(
  config: QuickStartConfig,
  encryptedData: string,
): Promise<UserProfileResult> {
  const endpoint = assertHttpEndpoint(
    config.userProfileUrl.trim() || DEFAULT_DEMO_USER_PROFILE_URL,
    '敏感信息签名接口 URL（userProfileUrl）',
  )

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      app_id: config.appId.trim(),
      user_id: config.userId.trim(),
      encrypted_data: encryptedData,
    }),
  })

  if (!response.ok) {
    throw new Error(`获取用户敏感信息失败（HTTP ${response.status}）`)
  }

  const result = (await response.json()) as ProfileEndpointResponse
  const payload = result.data?.user_profile_data ?? result.user_profile_data
  if (!payload) {
    throw new Error(result.ret_msg || '后端接口未返回有效的 user_profile_data')
  }

  const parsed =
    typeof payload === 'string'
      ? (JSON.parse(payload) as UserProfileResult & {
          userInfo?: { nickname?: string; avatar?: string; avatarUrl?: string }
        })
      : (payload as UserProfileResult & {
          userInfo?: { nickname?: string; avatar?: string; avatarUrl?: string }
        })

  if (parsed?.userInfo) {
    const avatar = parsed.userInfo.avatar ?? parsed.userInfo.avatarUrl ?? ''
    return {
      ...parsed,
      userInfo: {
        ...parsed.userInfo,
        avatar,
      },
    } as UserProfileResult
  }

  return parsed as UserProfileResult
}
