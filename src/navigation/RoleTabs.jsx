// Swiggy/Rapido-style bottom tab bar shared by all four roles.
// White floating bar, brand-green active state, safe-area aware.
//
// Builder (CONTRACTOR) only: tab labels follow the selected language (web keys)
// and the tabs carry the web sidebar's badges (BuilderInbox).
import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { getFocusedRouteNameFromRoute, useNavigation, useRoute } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLanguage } from '../i18n/LanguageContext'
import { useNotifications } from '../notifications/NotificationsContext'
import { useTheme } from '../theme/ThemeContext'
import { COLORS, SHADOW } from '../theme/tokens'
import { TAB_CONFIGS } from './tabConfigs'
import { BuilderInboxProvider, useBuilderInbox } from '../components/builder/BuilderInbox'
import { useEquipment } from '../screens/supplier/equipment/EquipmentContext'
import { useLabour } from '../screens/supplier/labour/LabourContext'
import ViswaChat from '../components/assistant/ViswaChat'

// Set EXPO_PUBLIC_ASSISTANT_ENABLED=false to hide Viswa (web VITE_ASSISTANT_ENABLED).
const ASSISTANT_ENABLED = process.env.EXPO_PUBLIC_ASSISTANT_ENABLED !== 'false'

const Tab = createBottomTabNavigator()

// The tab bar's icons: Ionicons, filled on the open tab and outlined on the
// others (the usual pattern in polished apps). A tab not listed here keeps its
// config icon.
const TAB_ICONS = {
  OwnerHomeTab: 'home', OwnerProjectsTab: 'construct', OwnerShopTab: 'storefront', OwnerProfileTab: 'person-circle',
  ContractorHomeTab: 'grid', ContractorProjectsTab: 'construct', ContractorRequestsTab: 'document-text',
  ContractorPartnersTab: 'people', ContractorMoreTab: 'ellipsis-horizontal-circle',
  SupplierHomeTab: 'grid', SupplierProductsTab: 'cube', SupplierOrdersTab: 'bag-handle', SupplierRequestsTab: 'document-text',
  SupplierInventoryTab: 'file-tray-stacked', SupplierAssignmentsTab: 'car',
  SupplierLabourServicesTab: 'hammer', SupplierLabourAssignmentsTab: 'people',
  EngineerHomeTab: 'grid', EngineerProjectsTab: 'construct', EngineerSuppliersTab: 'cart', EngineerJobsTab: 'briefcase',
  EngineerMoreTab: 'ellipsis-horizontal-circle',
}

/** The tab's icon: filled + a soft pill behind it when open, outlined when not. */
function TabIcon({ name, Fallback, color, focused, activeBackground }) {
  const icon = TAB_ICONS[name]
  return (
    <View style={{ width: 56, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: focused ? activeBackground : 'transparent' }}>
      {icon ? (
        <Ionicons name={focused ? icon : `${icon}-outline`} size={22} color={color} />
      ) : (
        <Fallback size={22} color={color} strokeWidth={focused ? 2.4 : 1.8} />
      )}
    </View>
  )
}

const badgeText = (count) => (count > 0 ? (count > 9 ? '9+' : count) : undefined)

/** The web sidebar badges, per Builder tab. */
function builderBadges(inbox) {
  const counts = inbox.notificationCounts || {}
  return {
    ContractorRequestsTab: badgeText(inbox.unreadRequests),
    ContractorProjectsTab: badgeText(counts.projects || 0),
    ContractorPartnersTab: badgeText(counts.engineers || 0),
    // Find Clients is on the dashboard, so its count is on Home.
    ContractorHomeTab: badgeText(inbox.unseenClients || counts.findClients || 0),
    // Messages and the profile live under More.
    ContractorMoreTab: badgeText((inbox.unreadMessages || 0) + (counts.profile || 0)),
  }
}

function makeRoleTabs(role) {
  const tabs = TAB_CONFIGS[role]

  // `badges` (Builder only) overrides the per-tab notification badge;
  // `extraBadges` sets the badge of the tabs it names (Supplier Assignments).
  function TabsNavigator({ badges, extraBadges }) {
    // Android draws edge-to-edge, so the bar must clear the system navigation
    // buttons itself; a fixed height would put the tabs underneath them.
    const insets = useSafeAreaInsets()
    const { t } = useLanguage()
    const { badgeCounts } = useNotifications()
    const { isDark } = useTheme()
    const bottom = Math.max(insets.bottom, 8)
    return (
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          // A plain press, without Android's grey ripple spreading over the tab;
          // the pill behind the open tab's icon shows the selection.
          tabBarButton: ({ ref, ...props }) => <Pressable {...props} android_ripple={null} />,
          tabBarActiveTintColor: COLORS.brand[700],
          tabBarInactiveTintColor: COLORS.slate[400],
          tabBarStyle: {
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
            borderTopWidth: 0,
            height: 58 + bottom,
            paddingTop: 8,
            paddingBottom: bottom,
            ...SHADOW.card,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            // The app's own font: a bare fontWeight '800' falls back to a serif
            // face on phones whose system font has no such weight (Moto Edge).
            fontFamily: 'Inter_700Bold',
          },
          tabBarBadgeStyle: { backgroundColor: '#e11d48', color: '#fff', fontSize: 10, fontFamily: 'Inter_700Bold' },
        }}
      >
        {tabs.map(({ name, label, labelKey, badgeSections, icon: Icon, component }) => {
          // Unread notifications for the sections this tab leads to, as the web's nav badges.
          const sectionBadge = (badgeSections || []).reduce((total, section) => total + Number(badgeCounts?.[section] || 0), 0)
          const badge = extraBadges && name in extraBadges ? extraBadges[name] : badges ? badges[name] : badgeText(sectionBadge)
          return (
            <Tab.Screen
              key={name}
              name={name}
              component={component}
              options={{
                tabBarLabel: labelKey ? t(labelKey) : label,
                tabBarBadge: badge,
                tabBarIcon: ({ color, focused }) => (
                  <TabIcon name={name} Fallback={Icon} color={color} focused={focused} activeBackground={isDark ? 'rgba(46,125,85,0.25)' : '#e3f1e9'} />
                ),
              }}
            />
          )
        })}
      </Tab.Navigator>
    )
  }

  // Equipment / Labour Supplier: Assignments counts the accepted requests
  // (web SupplierDashboard nav: equipmentAssignments / laborAssignments).
  function EquipmentTabsNavigator() {
    const { requests } = useEquipment()
    const accepted = requests.filter((request) => request.status === 'ACCEPTED').length
    return <TabsNavigator extraBadges={{ SupplierAssignmentsTab: badgeText(accepted) }} />
  }
  function LabourTabsNavigator() {
    const { requests } = useLabour()
    const accepted = requests.filter((request) => request.status === 'ACCEPTED').length
    return <TabsNavigator extraBadges={{ SupplierLabourAssignmentsTab: badgeText(accepted) }} />
  }
  // Builder: the web sidebar's badges (BuilderInbox).
  function BuilderTabsWithBadges() {
    const inbox = useBuilderInbox()
    return <TabsNavigator badges={builderBadges(inbox)} />
  }
  function BuilderTabsNavigator() {
    return (
      <BuilderInboxProvider>
        <BuilderTabsWithBadges />
      </BuilderInboxProvider>
    )
  }

  const Inner = role === 'SUPPLIER_EQUIPMENT' ? EquipmentTabsNavigator
    : role === 'SUPPLIER_LABOUR' ? LabourTabsNavigator
      : role === 'CONTRACTOR' ? BuilderTabsNavigator
        : TabsNavigator

  // Every role: the tabs plus Viswa, the assistant bubble (the live web's
  // AssistantMount shows it to every signed-in user), just above the tab bar.
  return function RoleTabsNavigator() {
    return (
      <WithViswa roleKey={role}>
        <Inner />
      </WithViswa>
    )
  }
}

/**
 * The role's tabs with Viswa on top. The route is the dashboard screen's (a
 * Supplier's tabs render inside SupplierHome, not as a screen of their own), and
 * its nested state names the focused tab.
 */
function WithViswa({ roleKey, children }) {
  const navigation = useNavigation()
  const route = useRoute()
  const insets = useSafeAreaInsets()
  const currentTab = getFocusedRouteNameFromRoute(route) ?? TAB_CONFIGS[roleKey][0].name
  return (
    <View style={{ flex: 1 }}>
      {children}
      {ASSISTANT_ENABLED ? (
        <ViswaChat navigation={navigation} roleKey={roleKey} currentTab={currentTab} bottom={58 + Math.max(insets.bottom, 8) + 14} />
      ) : null}
    </View>
  )
}

export const OwnerTabs = makeRoleTabs('OWNER')
export const ContractorTabs = makeRoleTabs('CONTRACTOR')
export const SupplierEquipmentTabs = makeRoleTabs('SUPPLIER_EQUIPMENT')
export const SupplierLabourTabs = makeRoleTabs('SUPPLIER_LABOUR')
export const SupplierTabs = makeRoleTabs('SUPPLIER')
export const EngineerTabs = makeRoleTabs('ENGINEER')