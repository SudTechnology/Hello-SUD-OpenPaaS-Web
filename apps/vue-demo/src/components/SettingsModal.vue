<script setup lang="ts">
import {
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { onBeforeUnmount, reactive, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    config: QuickStartConfig
    resetVersion?: number
    sdkInitialized?: boolean
    hasSessionOverrides?: boolean
    notice?: string | null
  }>(),
  {
    resetVersion: 0,
    sdkInitialized: false,
    hasSessionOverrides: false,
    notice: null,
  },
)

const emit = defineEmits<{
  clearNotice: []
  save: [draft: QuickStartConfig]
  resetConfig: []
  disposeSdk: []
  close: []
}>()

const draft = reactive<QuickStartConfig>({ ...props.config })

const hostname =
  typeof window !== 'undefined' ? window.location.hostname : '-'

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

watch(
  () => [props.open, props.resetVersion] as const,
  ([isOpen]) => {
    if (isOpen) {
      Object.assign(draft, props.config)
      window.addEventListener('keydown', onKeyDown)
    } else {
      window.removeEventListener('keydown', onKeyDown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})

function updateDraft(patch: Partial<QuickStartConfig>) {
  Object.assign(draft, patch)
  if (props.notice) emit('clearNotice')
}

function handleSubmit() {
  const normalized: QuickStartConfig =
    draft.authMode === 'endpoint'
      ? {
          ...draft,
          userSignatureUrl:
            draft.userSignatureUrl.trim() || DEFAULT_DEMO_USER_SIGNATURE_URL,
          userProfileUrl:
            draft.userProfileUrl.trim() || DEFAULT_DEMO_USER_PROFILE_URL,
        }
      : { ...draft }
  emit('save', normalized)
}
</script>

<template>
  <div
    v-if="open"
    class="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="SDK 接入配置"
    @click.self="emit('close')"
  >
    <div class="modal-card">
      <div class="modal-head">
        <h3>接入配置</h3>
        <span class="modal-hint mono">包名: {{ hostname }}</span>
      </div>

      <p class="modal-hint">
        可在 .env.local 预设参数，或在此临时填写联调。Web 包名需在控制台配置为当前域名。
      </p>

      <div v-if="notice" class="modal-notice" role="alert">
        {{ notice }}
      </div>

      <form class="modal-form" @submit.prevent="handleSubmit">
        <label class="field">
          <span>App ID</span>
          <input
            type="text"
            :value="draft.appId"
            :disabled="sdkInitialized"
            placeholder="YOUR_APP_ID"
            @input="updateDraft({ appId: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <label class="field">
          <span>App Key</span>
          <input
            type="password"
            :value="draft.appKey"
            :disabled="sdkInitialized"
            placeholder="YOUR_APP_KEY"
            @input="updateDraft({ appKey: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <div class="field">
          <span>用户签名来源 (userSignature)</span>
          <div class="segmented">
            <button
              type="button"
              :class="{ active: draft.authMode === 'endpoint' }"
              @click="
                updateDraft({
                  authMode: 'endpoint',
                  userSignatureUrl:
                    draft.userSignatureUrl.trim() ||
                    DEFAULT_DEMO_USER_SIGNATURE_URL,
                  userProfileUrl:
                    draft.userProfileUrl.trim() || DEFAULT_DEMO_USER_PROFILE_URL,
                })
              "
            >
              宿主后端接口
            </button>
            <button
              type="button"
              :class="{ active: draft.authMode === 'manual' }"
              @click="updateDraft({ authMode: 'manual' })"
            >
              手动粘贴
            </button>
          </div>
        </div>

        <label v-if="draft.authMode === 'manual'" class="field">
          <span>userSignature</span>
          <textarea
            rows="3"
            :value="draft.userSignature"
            placeholder="粘贴宿主服务端签发的 userSignature"
            @input="
              updateDraft({
                userSignature: ($event.target as HTMLTextAreaElement).value,
              })
            "
          />
        </label>

        <template v-else>
          <label class="field">
            <span>签名接口 URL（留空默认官方演示后端）</span>
            <input
              type="url"
              :value="draft.userSignatureUrl"
              :placeholder="DEFAULT_DEMO_USER_SIGNATURE_URL"
              @input="
                updateDraft({
                  userSignatureUrl: ($event.target as HTMLInputElement).value,
                })
              "
            />
          </label>
          <label class="field">
            <span>敏感资料接口 URL（留空默认官方演示后端）</span>
            <input
              type="url"
              :value="draft.userProfileUrl"
              :placeholder="DEFAULT_DEMO_USER_PROFILE_URL"
              @input="
                updateDraft({
                  userProfileUrl: ($event.target as HTMLInputElement).value,
                })
              "
            />
          </label>
          <label class="field">
            <span>User ID</span>
            <input
              type="text"
              :value="draft.userId"
              placeholder="demo-user-001"
              @input="updateDraft({ userId: ($event.target as HTMLInputElement).value })"
            />
          </label>
        </template>

        <label class="field">
          <span>业务参数 query（可选）</span>
          <input
            type="text"
            :value="draft.query"
            placeholder="source=lobby"
            @input="updateDraft({ query: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <label class="field">
          <span>服务区域 zoneId（可选）</span>
          <input
            type="text"
            :value="draft.zoneId"
            placeholder="cn / sea"
            @input="updateDraft({ zoneId: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <div class="modal-footer">
          <button
            v-if="sdkInitialized"
            type="button"
            class="btn btn-danger btn-sm"
            @click="emit('disposeSdk')"
          >
            重置 SDK
          </button>
          <button
            v-else-if="hasSessionOverrides"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="emit('resetConfig')"
          >
            恢复默认
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="emit('close')"
          >
            关闭
          </button>
          <button type="submit" class="btn btn-primary btn-sm">
            保存
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
