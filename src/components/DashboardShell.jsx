// Shared chrome for the four role dashboards: greeting header with the user's
// name and role, a notification bell wired to GET /notifications, pull-to-
// refresh, and consistent loading / error / empty states.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { View, Text, ScrollView, RefreshControl, Pressable } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Bell, LogOut, Globe, MessageCircle, Moon, Sun } from 'lucide-react-native'
import { useTheme } from '../theme/ThemeContext'
import { useNavigation } from '@react-navigation/native'
import { useNotifications } from '../notifications/NotificationsContext'
import { useSelector } from 'react-redux'
import { useLogoutConfirm } from './LogoutConfirm'
import { useLanguage } from '../i18n/LanguageContext'
import { imageSource } from '../api/client'
import { useResponsive } from '../hooks/useResponsive'
import { ContentWrap } from './Responsive'
import ScreenHeader from './ScreenHeader'
// Where the header photo leads, per role: the Owner's Profile tab, the
// Builder's and Site Engineer's Profile Settings, the Supplier's profile.
const PROFILE_SCREEN_BY_ROLE = {
  OWNER: 'OwnerProfileTab',
  CONTRACTOR: 'BuilderProfileSettings',
  ENGINEER: 'EngineerProfile',
  SUPPLIER: 'SupplierProfile',
}
import { ToastHost } from './Toast'
import { ScrollToErrorProvider, useScrollToErrorContainer } from './ScrollToError'
import WeatherButton from './weather/WeatherButton'
import { SkeletonList, SkeletonRows } from './Skeleton'
import { SHADOW, COLORS } from '../theme/tokens'
import { createStyles } from '../theme/createStyles'
import { useSupplier } from '../screens/supplier/SupplierContext'
import { optionLabel, SUPPLIER_TYPE_KEYS } from '../i18n/optionKeys'

/**
 * Small async-data hook so every dashboard panel handles loading/error/refresh
 * the same way instead of each screen re-inventing it.
 */
export function useAsyncData(loader, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const run = useCallback(async () => {
    try {
      setError('')
      const result = await loader()
      setData(result)
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Could not load this yet.')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    run()
  }, [run])

  return { data, loading, error, reload: run, setData }
}

// Set by screens whose scroll content already carries the side gutter, so a
// Panel inside them does not add a second one.
const InsetContext = createContext(false)
export function InsetArea({ children }) {
  return <InsetContext.Provider value>{children}</InsetContext.Provider>
}

export function Panel({ title, action, children, style }) {
  const { gutter } = useResponsive()
  const inset = useContext(InsetContext)
  return (
    <View
      style={[styles.view, SHADOW.card, { marginHorizontal: inset ? 0 : gutter }, style]}
    >
      <View style={styles.view2}>
        <Text style={[styles.text, { fontSize: 16, letterSpacing: -0.4 }]}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  )
}

/**
 * Loading / error / empty / content for one panel. While loading it shows a
 * skeleton: `skeleton` 'rows' (default, for inside a panel), 'cards' (a
 * screen's own list of cards), or any element (a shape of the screen's own).
 */
export function PanelState({ loading, error, empty, emptyText, skeleton = 'rows', count = 3, children }) {
  if (loading) {
    if (skeleton && typeof skeleton === 'object') return skeleton
    return skeleton === 'cards' ? <SkeletonList count={count} /> : <SkeletonRows count={count} />
  }
  if (error) {
    return (
      <Text style={[styles.text2, { fontSize: 13, lineHeight: 19 }]}>
        {error}
      </Text>
    )
  }
  if (empty) {
    return (
      <Text style={[styles.text3, { fontSize: 13.5 }]}>
        {emptyText}
      </Text>
    )
  }
  return children
}

export function MetricRow({ items }) {
  const { gutter } = useResponsive()
  return (
    <View style={[styles.view4, { gap: 10, marginHorizontal: gutter }]}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.view5, SHADOW.card]}
        >
          <Text style={[styles.text4, { fontSize: 21 }]}>
            {item.value}
          </Text>
          <Text style={[styles.text5, { fontSize: 11, lineHeight: 14 }]}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  )
}

// A small red count on a header icon, "9+" past nine (as the web's bell).
function CountBadge({ count }) {
  if (!count) return null
  return (
    <View style={styles.view6}>
      <Text style={[styles.text6, { fontSize: 9 }]}>{count > 9 ? '9+' : count}</Text>
    </View>
  )
}

/**
 * A screen opened from inside a tab (the Builder's More sections) wraps its
 * content in <ShellBackBar title onBack extra>. Any DashboardShell inside then
 * draws the slim page header (back + title, as on Portfolio) instead of the
 * dashboard header, with optional extra content (e.g. tabs) just below it.
 */
const ShellBackContext = createContext(null)
export function ShellBackBar({ title, onBack, extra, children }) {
  const outer = useContext(ShellBackContext)
  const value = useMemo(
    () => ({ title: title ?? outer?.title, onBack: onBack ?? outer?.onBack, extra: extra ?? outer?.extra }),
    [title, onBack, extra, outer],
  )
  return <ShellBackContext.Provider value={value}>{children}</ShellBackContext.Provider>
}

// `scrollRef` reaches the page's ScrollView, e.g. to scroll a form to the field
// that failed validation.
export default function DashboardShell({ children, refreshing, onRefresh, onOpenNotifications, scrollRef }) {
  const insets = useSafeAreaInsets()
  const { t, td } = useLanguage()
  const user = useSelector((state) => state.auth.user)
  const { gutter } = useResponsive()
  // The header's log-out button asks first, in the app's own popup.
  const { askLogout, logoutModal } = useLogoutConfirm()
  const navigation = useNavigation()
  const { unreadCount, unreadMessages } = useNotifications()
  const back = useContext(ShellBackContext)
  // The header photo opens the account's profile screen (every role); the
  // photo is changed there, by tapping it.
  const openProfile = () => navigation.navigate(PROFILE_SCREEN_BY_ROLE[user?.role] || 'OwnerProfileTab')
  const { profile: supplierProfile } = useSupplier()
  const ownScrollRef = useRef(null)
  const pageScrollRef = scrollRef || ownScrollRef
  const errorScroll = useScrollToErrorContainer(pageScrollRef)

  const roleLabelKey =
    {
      OWNER: 'role.owner',
      CONTRACTOR: 'role.contractor',
      SUPPLIER: 'role.supplier',
      ENGINEER: 'role.engineer',
    }[user?.role] || 'role.owner'
  // A supplier's label follows their saved category ("Material Supplier"), as
  // the web header does, falling back to "Supplier" until the profile loads.
  const roleLabel = user?.role === 'SUPPLIER' && supplierProfile?.supplier_category
    ? optionLabel(t, SUPPLIER_TYPE_KEYS, supplierProfile.supplier_category)
    : t(roleLabelKey)
  return (
    <View style={styles.view7}>
      {back?.onBack ? (
        // Opened from inside a tab (Builder More sections): the slim page header
        // the stack pages use (Portfolio, Plan & billing), not the dashboard one.
        <>
          <ScreenHeader title={back.title} onBack={back.onBack} />
          {back.extra ? (
            <View style={styles.backBar}>
              <ContentWrap>
                <View style={{ paddingHorizontal: gutter, paddingVertical: 10 }}>{back.extra}</View>
              </ContentWrap>
            </View>
          ) : null}
        </>
      ) : (
        <View style={[styles.view8, { paddingTop: insets.top }]}>
          <ContentWrap>
          <View style={[styles.view9, { gap: 4, paddingHorizontal: gutter }]}>
            <Pressable
              onPress={openProfile}
              accessibilityRole="button"
              accessibilityLabel={t('ui.profile')}
              style={styles.view10}
            >
              {user?.profile_image_url ? (
                <Image source={imageSource(user.profile_image_url)} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : (
                <View style={styles.view11}>
                  <Text style={[styles.text7, { fontSize: 16 }]}>
                    {(user?.name || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </Pressable>
            <View style={styles.scrollView}>
              <Text style={[styles.text7, { fontSize: 17, letterSpacing: -0.4 }]} numberOfLines={1}>
                {td(user?.name) || '—'}
              </Text>
              <Text style={[styles.text8, { fontSize: 12 }]}>
                {roleLabel}
              </Text>
            </View>
              
            {/* Weather, messages, notifications and sign out only: Language and
                Dark Mode are in each role's profile (PreferenceRows). */}
            <WeatherButton />
            <Pressable onPress={() => navigation.navigate('Messages')} accessibilityLabel={t('dash.common.messages')} style={styles.pressable}>
              <MessageCircle size={19} color="#c3dccd" />
              <CountBadge count={unreadMessages} />
            </Pressable>
            <Pressable
              onPress={onOpenNotifications || (() => navigation.navigate('Notifications'))}
              accessibilityLabel={t('dash.common.notifications')}
              style={styles.pressable}
            >
              <Bell size={19} color="#c3dccd" />
              <CountBadge count={unreadCount} />
            </Pressable>
            <Pressable onPress={askLogout} accessibilityLabel={t('ui.logout')} style={styles.pressable}>
              <LogOut size={19} color="#c3dccd" />
            </Pressable>
          </View>
          </ContentWrap>
        </View>
      )}

      <ScrollView
        ref={pageScrollRef}
        {...errorScroll.scrollProps}
        style={styles.scrollView}
        // A tap on a button reaches it even while the keyboard is open (also for
        // pop-up screens opened from this page, whose touches pass through it).
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={COLORS.brand[700]} colors={[COLORS.brand[700]]} />
          ) : undefined
        }
      >
        <ScrollToErrorProvider value={errorScroll.value}>
          <ContentWrap>{children}</ContentWrap>
        </ScrollToErrorProvider>
      </ScrollView>
      <ToastHost />
      {logoutModal}
    </View>
  )
}

const styles = createStyles((c) => ({
  view: { marginBottom: 14, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 17.5 },
  view2: { marginBottom: 10.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  text: { fontFamily: 'Manrope_800ExtraBold', color: c.text },
  view3: { alignItems: 'center', paddingVertical: 28 },
  text2: { paddingVertical: 14, fontFamily: 'Inter_400Regular', color: '#dc2626' },
  text3: { paddingVertical: 14, fontFamily: 'Inter_400Regular', color: c.textFaint },
  view4: { marginBottom: 14, flexDirection: 'row' },
  view5: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 10.5, paddingVertical: 14 },
  text4: { fontFamily: 'Manrope_800ExtraBold', color: c.brandTextStrong },
  text5: { marginTop: 1.75, fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  view6: { position: 'absolute', right: 1.75, top: 1.75, height: 14, minWidth: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 9999, backgroundColor: '#dc2626', paddingHorizontal: 3.5 },
  text6: { fontFamily: 'Inter_700Bold', color: '#ffffff' },
  view7: { flex: 1, backgroundColor: c.canvas },
  view8: { backgroundColor: '#134127', paddingBottom: 10.5 },
  view9: { flexDirection: 'row', alignItems: 'center', paddingTop: 10.5 },
  view10: { height: 38.5, width: 38.5, overflow: 'hidden', borderRadius: 9999, backgroundColor: '#236645' },
  view11: { height: '100%', width: '100%', alignItems: 'center', justifyContent: 'center' },
  text7: { fontFamily: 'Manrope_800ExtraBold', color: '#ffffff' },
  scrollView: { flex: 1 },
  text8: { fontFamily: 'Inter_500Medium', color: '#9dc5af' },
  pressable: { padding: 4 },
  backBar: { backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.border },
}))
