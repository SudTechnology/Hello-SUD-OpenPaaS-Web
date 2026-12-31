import {
  getLocale,
  type Locale,
  type MessageKey,
  setLocale,
  subscribeLocale,
  translate,
} from '@hello-sud/quickstart-core'
import { onBeforeUnmount, ref } from 'vue'

export function useLocale() {
  const locale = ref<Locale>(getLocale())

  const unsubscribe = subscribeLocale((next) => {
    locale.value = next
  })

  onBeforeUnmount(() => {
    unsubscribe()
  })

  function t(
    key: MessageKey,
    params?: Record<string, string | number>,
  ): string {
    return translate(locale.value, key, params)
  }

  return {
    locale,
    setLocale,
    t,
  }
}
