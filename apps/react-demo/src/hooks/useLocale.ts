import {
  createTranslator,
  getLocale,
  type Locale,
  setLocale,
  subscribeLocale,
} from '@hello-sud/quickstart-core'
import { useEffect, useMemo, useState } from 'react'

export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>(() => getLocale())

  useEffect(() => {
    const unsubscribe = subscribeLocale((next) => {
      setLocaleState(next)
    })
    return unsubscribe
  }, [])

  const t = useMemo(() => createTranslator(locale), [locale])

  return {
    locale,
    setLocale,
    t,
  }
}
