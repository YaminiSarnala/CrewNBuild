// ---------------------------------------------------------------------------
// Port of the web src/i18n/LanguageContext.jsx.
//
// translations.js is copied from the web file — all 7 languages
// (English, العربية, తెలుగు, हिन्दी, தமிழ், ಕನ್ನಡ, മലയാളം) carry over unchanged.
//
// Changes for React Native:
//   - localStorage        -> AsyncStorage (async, so there's a `ready` flag)
//   - navigator.language  -> expo-localization-free device locale via RN's
//                            NativeModules settings, with an 'en' fallback
//   - document.dir='rtl'  -> I18nManager.forceRTL(). NOTE: on native, flipping
//                            RTL requires an app RELOAD to fully apply. We warn
//                            the user rather than silently half-applying it.
// ---------------------------------------------------------------------------
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { DevSettings, I18nManager, NativeModules, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Updates from 'expo-updates'
import { LANGUAGES, TRANSLATIONS as WEB_TRANSLATIONS } from './translations.js'
import { MOBILE_TRANSLATIONS } from './mobileTranslations.js'
import { getActiveLanguage, setActiveLanguage } from './activeLanguage'
import {
  BATCH_DELAY, cachedTranslation, fetchTranslations, isTranslatableText, loadStoredTranslations,
} from './dynamicTranslation'

// The web table plus the mobile-only keys (mobile.*, see mobileTranslations.js).
const TRANSLATIONS = Object.fromEntries(
  Object.entries(WEB_TRANSLATIONS).map(([code, table]) => [code, { ...table, ...(MOBILE_TRANSLATIONS[code] || {}) }]),
)

/**
 * `t` for code that is not a component (Builder helpers). Same lookup as
 * i18n/translate.js, but it also knows the mobile-only keys.
 */
export function translate(key, values = {}) {
  const template = TRANSLATIONS[getActiveLanguage()]?.[key] ?? TRANSLATIONS.en[key] ?? key
  return Object.entries(values).reduce(
    (translatedText, [name, value]) => translatedText.split(`{${name}}`).join(String(value)),
    template,
  )
}

/** Prefer the `t` a caller passed, else translate from the active language. */
export function translatorFrom(t) {
  return typeof t === 'function' ? t : translate
}

const STORAGE_KEY = 'octabuild_language'
const SUPPORTED_CODES = new Set(LANGUAGES.map(({ code }) => code))
const RTL_CODES = new Set(['ar'])
const RTL_RELOAD_KEY = 'octabuild_rtl_reload_at'

/**
 * Saves the layout direction this language needs on the phone (it is kept
 * there across launches) and says whether the running app still has the other one.
 * Always written, never skipped: choosing Arabic and then English before a restart
 * left "right to left" saved, and the next launch showed English mirrored.
 */
function saveDirection(code) {
  const rtl = RTL_CODES.has(code)
  I18nManager.allowRTL(rtl)
  I18nManager.forceRTL(rtl)
  return I18nManager.isRTL !== rtl
}

/**
 * At launch: when the saved direction does not match the language (a phone left
 * mirrored by the bug above), fix it and restart once. Not again within a minute,
 * so a phone that will not take the direction can never loop.
 */
async function fixDirectionAtLaunch(code) {
  if (!saveDirection(code)) return
  const last = Number(await AsyncStorage.getItem(RTL_RELOAD_KEY).catch(() => 0)) || 0
  if (Date.now() - last < 60000) return
  await AsyncStorage.setItem(RTL_RELOAD_KEY, String(Date.now())).catch(() => {})
  try {
    if (__DEV__) DevSettings.reload()
    else await Updates.reloadAsync()
  } catch {
    // The direction is saved; the next launch shows it.
  }
}

const LanguageContext = createContext(null)

// Same error-message -> translation-key map as the web app.
const MESSAGE_KEYS = {
  'Unable to login. Please check your credentials.': 'error.login',
  'Invalid username/email or password': 'error.credentials',
  'Unable to create account. Please check the form.': 'error.signup',
  'Email already registered': 'error.emailRegistered',
}

function deviceLanguage() {
  try {
    const locale =
      Platform.OS === 'ios'
        ? NativeModules.SettingsManager?.settings?.AppleLocale ||
          NativeModules.SettingsManager?.settings?.AppleLanguages?.[0]
        : NativeModules.I18nManager?.localeIdentifier
    const code = String(locale || 'en').split(/[-_]/)[0]
    return SUPPORTED_CODES.has(code) ? code : 'en'
  } catch {
    return 'en'
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en')
  const [ready, setReady] = useState(false)
  const [rtlReloadNeeded, setRtlReloadNeeded] = useState(false)

  // Published during render, not in an effect, so the plain formatters in
  // utils/formatters.js use the right language on this very render.
  setActiveLanguage(language)

  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (cancelled) return
        const code = SUPPORTED_CODES.has(stored) ? stored : deviceLanguage()
        setLanguageState(code)
        setReady(true)
        fixDirectionAtLaunch(code)
      })
      .catch(() => {
        if (!cancelled) {
          const code = deviceLanguage()
          setLanguageState(code)
          setReady(true)
          fixDirectionAtLaunch(code)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const setLanguage = useCallback((code) => {
    if (!SUPPORTED_CODES.has(code)) return
    setLanguageState(code)
    AsyncStorage.setItem(STORAGE_KEY, code).catch(() => {})

    // Layout direction only fully applies after a restart on native.
    setRtlReloadNeeded(saveDirection(code))
  }, [])

  const t = useCallback(
    (key, values = {}) => {
      const template = TRANSLATIONS[language]?.[key] ?? TRANSLATIONS.en[key] ?? key
      return Object.entries(values).reduce(
        (translatedText, [name, value]) => translatedText.split(`{${name}}`).join(String(value)),
        template,
      )
    },
    [language],
  )

  const translateMessage = useCallback(
    (message) => {
      if (!message) return ''
      const key = MESSAGE_KEYS[String(message).trim()]
      return key ? t(key) : message
    },
    [t],
  )

  // --- Text people typed -------------------------------------------------
  //
  // `t` covers the interface's own words. `td` covers the rest: a project
  // description, a company name, a person's name. Those have no key, so they
  // are translated on demand by the backend and the answers are cached.
  //
  // `td` is called during render and must return synchronously, so an unknown
  // string is queued and its *original* is returned. When the batch comes back,
  // `dynamicVersion` changes, every consumer re-renders, and the same call now
  // finds the translation in the cache.
  const [dynamicVersion, setDynamicVersion] = useState(0)
  const pendingRef = useRef(new Set())
  const timerRef = useRef(null)

  // English is what is stored, so nothing needs asking for.
  const translatesDynamicText = language !== 'en'

  // Answers saved on an earlier launch, merged in once per language.
  useEffect(() => {
    if (!translatesDynamicText) return undefined
    let cancelled = false
    loadStoredTranslations(language).then((changed) => {
      if (changed && !cancelled) setDynamicVersion((version) => version + 1)
    })
    return () => {
      cancelled = true
    }
  }, [language, translatesDynamicText])

  const flushPending = useCallback(async () => {
    timerRef.current = null
    const texts = [...pendingRef.current]
    pendingRef.current = new Set()
    if (!texts.length) return
    const changed = await fetchTranslations(language, texts)
    if (changed) setDynamicVersion((version) => version + 1)
  }, [language])

  const td = useCallback(
    (value) => {
      if (value === null || value === undefined) return ''
      const text = typeof value === 'string' ? value : String(value)
      if (!translatesDynamicText || !text.trim() || !isTranslatableText(text)) return text

      const cached = cachedTranslation(language, text)
      if (cached !== undefined) return cached

      // Queueing only touches a ref and schedules a timer, so calling this
      // during render neither updates state nor repeats work.
      pendingRef.current.add(text)
      if (timerRef.current === null) {
        timerRef.current = setTimeout(flushPending, BATCH_DELAY)
      }
      return text
    },
    // dynamicVersion is a dependency on purpose: a new `td` makes consumers re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, translatesDynamicText, flushPending, dynamicVersion],
  )

  // A language change abandons a batch queued for the previous language; those
  // strings are re-queued by the render that follows.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      pendingRef.current = new Set()
    }
  }, [language])

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      languages: LANGUAGES,
      t,
      td,
      translateMessage,
      ready,
      isRTL: RTL_CODES.has(language),
      rtlReloadNeeded,
      dismissRtlNotice: () => setRtlReloadNeeded(false),
    }),
    [language, setLanguage, t, td, translateMessage, ready, rtlReloadNeeded],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider')
  return context
}