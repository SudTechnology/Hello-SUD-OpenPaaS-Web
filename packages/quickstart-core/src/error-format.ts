import { ClientErrorCode, SDKError, WebSdkErrorCode } from '@sudtech/op-sdk'

export type FormattedErrorOrigin = 'server' | 'client' | 'web' | 'host'

export interface FormattedSDKError {
  code?: number
  kind: string
  origin: FormattedErrorOrigin
  message: string
  hint: string
  needsSessionReset: boolean
}

const ERROR_HINTS: Record<number, string> = {
  [ClientErrorCode.NetworkError]: '网络请求失败，请检查网络连接及跨域 / HTTPS 配置。',
  [ClientErrorCode.GameStartCancelled]:
    '启动期间触发了 SDK 销毁或重新鉴权，请等待新鉴权完成后重新启动游戏。',
  [ClientErrorCode.SdkNotInitialized]: '请先调用 SUDOP.initSDK 完成初始化。',
  [ClientErrorCode.InvalidParams]:
    '参数非法：请核对 appId、appKey、gameId、容器元素、terminal (1/2) 以及 readyTimeoutMs (> 0)。',
  [ClientErrorCode.RequestTimeout]: '请求超时，请检查网络状况后重试。',
  [WebSdkErrorCode.Unknown]:
    '游戏主动上报加载失败或发生未预期异常；请结合日志查看具体原因。',
  [WebSdkErrorCode.SdkAlreadyInitialized]:
    'SDK 已初始化，请直接复用当前实例，或先调用 uninitSDK() 后再重新初始化。',
  [WebSdkErrorCode.GameReadyTimeout]:
    '等待游戏连接超时：请检查游戏入口可达性、CSP frame-ancestors / X-Frame-Options 配置，以及是否为 Cocos 构建上传的有效 Web 包。',
  [WebSdkErrorCode.InvalidResponse]: '服务端响应结构异常，请核对接口协议与服务状态。',
  [WebSdkErrorCode.HttpErrorWithoutRetCode]:
    '服务端返回 HTTP 错误，请结合日志中的状态码排查。',
  [WebSdkErrorCode.GameTokenInvalid]:
    '对应终端无有效 Web 包或构建登记摘要不匹配：请检查平台是否发布该 terminal 的 Web 包。',
  [WebSdkErrorCode.TokenRefreshFailed]:
    'SDK 会话已失效：必须先调用 uninitSDK() 销毁 SDK，再重新执行初始化、鉴权并注册宿主回调。',
  [WebSdkErrorCode.BridgeProtocolError]:
    '游戏桥接协议异常，请确认游戏包与当前 Web SDK 版本匹配。',
  [WebSdkErrorCode.SdkActionNotAllowed]:
    '当前状态不允许此操作：请确认按 initSDK -> auth -> startGame 顺序调用，且切换账号前已退出当前游戏。',
  [WebSdkErrorCode.WrapperNotRegistered]:
    '宿主未注册对应 Wrapper 回调，请通过 SUDOP.registerWrappedClient 补齐。',
  [WebSdkErrorCode.WrapperCallbackFailed]:
    '宿主 Wrapper 回调执行失败，请检查回调实现及后端接口返回。',
  [WebSdkErrorCode.GameAlreadyRunning]:
    '同一 SDK 实例仅允许运行一个游戏，请先调用 GameHandle.destroy() 退出当前游戏。',
  [WebSdkErrorCode.SdkDestroyed]: 'SDK 已销毁，请重新调用 SUDOP.initSDK 初始化。',
  [WebSdkErrorCode.RuntimeEnvironmentUnsupported]:
    '当前运行环境不支持浏览器 iframe 游戏容器。',
  [WebSdkErrorCode.ExtendedNamespaceNotRegistered]:
    '游戏调用了未注册的 Extended API 命名空间。',
  [WebSdkErrorCode.ExtendedMethodNotRegistered]:
    '游戏调用了 Extended API 中未暴露的方法。',
  [WebSdkErrorCode.ExtendedCallbackFailed]: 'Extended API 宿主回调执行失败。',
  [WebSdkErrorCode.ExtendedPayloadSerializationError]:
    'Extended API 调用参数无法被结构化克隆。',
  [WebSdkErrorCode.ExtendedNamespaceInvalid]:
    'Extended API 命名空间格式非法（仅支持字母、数字、下划线且不能以数字开头）。',
  [WebSdkErrorCode.ExtendedNamespaceReserved]:
    '禁止使用保留命名空间（sud、gameBridge）。',
  [WebSdkErrorCode.ExtendedClientInvalid]:
    'Extended client 必须为普通对象且至少包含一个可枚举函数。',
  [WebSdkErrorCode.ExtendedResultSerializationError]:
    'Extended API 返回值无法被结构化克隆。',
}

export function formatSDKError(error: unknown): FormattedSDKError {
  if (error instanceof SDKError) {
    const isLoadFailed = error.kind === 'GAME_LOAD_FAILED'
    const hint = isLoadFailed
      ? '游戏在握手后主动上报加载失败（GAME_LOAD_FAILED）；当前句柄仍有效，可退出或重试。'
      : (ERROR_HINTS[error.code] ??
        '请检查应用配置、Web 包名（应与当前页面 location.hostname 一致）及控制台日志。')

    return {
      code: error.code,
      kind: error.kind,
      origin: error.origin,
      message: error.message,
      hint,
      needsSessionReset: error.code === WebSdkErrorCode.TokenRefreshFailed,
    }
  }

  if (error instanceof Error) {
    return {
      kind: 'HOST_ERROR',
      origin: 'host',
      message: error.message,
      hint: '宿主前置配置或后端请求失败，请检查配置项与网络请求。',
      needsSessionReset: false,
    }
  }

  return {
    kind: 'UNKNOWN_ERROR',
    origin: 'host',
    message: String(error),
    hint: '发生未知异常，请打开开发者工具查看详情。',
    needsSessionReset: false,
  }
}
