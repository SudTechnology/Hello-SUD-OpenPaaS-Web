<script setup lang="ts">
import {
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  type QuickStartConfig,
} from '@hello-sud/quickstart-core'
import { onBeforeUnmount, reactive, watch } from 'vue'
import { useLocale } from '../composables/useLocale'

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

const { t } = useLocale()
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
    :aria-label="t('settingsModalAria')"
    @click.self="emit('close')"
  >
    <div class="modal-card">
      <div class="modal-head">
        <h3>{{ t('settingsTitle') }}</h3>
        <span class="modal-hint mono">
          {{ t('packageNameLabel', { hostname }) }}
        </span>
      </div>

      <p class="modal-hint">{{ t('settingsIntro') }}</p>

      <div v-if="notice" class="modal-notice" role="alert">
        {{ notice }}
      </div>

      <form class="modal-form" @submit.prevent="handleSubmit">
        <label class="field">
          <span>{{ t('appIdLabel') }}</span>
          <input
            type="text"
            :value="draft.appId"
            :disabled="sdkInitialized"
            placeholder="YOUR_APP_ID"
            @input="updateDraft({ appId: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <label class="field">
          <span>{{ t('appKeyLabel') }}</span>
          <input
            type="password"
            :value="draft.appKey"
            :disabled="sdkInitialized"
            placeholder="YOUR_APP_KEY"
            @input="updateDraft({ appKey: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <div class="field">
          <span>{{ t('authSourceLabel') }}</span>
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
              {{ t('authModeEndpoint') }}
            </button>
            <button
              type="button"
              :class="{ active: draft.authMode === 'manual' }"
              @click="updateDraft({ authMode: 'manual' })"
            >
              {{ t('authModeManual') }}
            </button>
          </div>
        </div>

        <label v-if="draft.authMode === 'manual'" class="field">
          <span>{{ t('userSignatureLabel') }}</span>
          <textarea
            rows="3"
            :value="draft.userSignature"
            :placeholder="t('userSignaturePlaceholder')"
            @input="
              updateDraft({
                userSignature: ($event.target as HTMLTextAreaElement).value,
              })
            "
          />
        </label>

        <template v-else>
          <label class="field">
            <span>{{ t('signatureUrlLabel') }}</span>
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
            <span>{{ t('profileUrlLabel') }}</span>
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
            <span>{{ t('userIdLabel') }}</span>
            <input
              type="text"
              :value="draft.userId"
              placeholder="demo-user-001"
              @input="updateDraft({ userId: ($event.target as HTMLInputElement).value })"
            />
          </label>
        </template>

        <label class="field">
          <span>{{ t('queryLabel') }}</span>
          <input
            type="text"
            :value="draft.query"
            placeholder="source=lobby"
            @input="updateDraft({ query: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <label class="field">
          <span>{{ t('zoneIdLabel') }}</span>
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
            {{ t('resetSdk') }}
          </button>
          <button
            v-else-if="hasSessionOverrides"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="emit('resetConfig')"
          >
            {{ t('restoreDefaults') }}
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="emit('close')"
          >
            {{ t('close') }}
          </button>
          <button type="submit" class="btn btn-primary btn-sm">
            {{ t('save') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
