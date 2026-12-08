// Viswa's answers carry buttons with WEB paths (/contractor/requests,
// /engineer/my-projects, /supplier/find-clients …). Per role, this maps each
// path to the app screen that shows the same thing, and the open tab back to
// the web path Viswa is told the user is on (current_page).
//
// `roleKey` is the role's TAB_CONFIGS key (OWNER, CONTRACTOR, ENGINEER,
// SUPPLIER, SUPPLIER_EQUIPMENT, SUPPLIER_LABOUR). A path the app has no screen
// for opens the role's Dashboard tab.
import { Linking } from 'react-native'
import { TAB_CONFIGS } from '../../navigation/tabConfigs'

const SUPPORT_EMAIL = 'support@crewnbuild.com'

// The supplier pages (web /supplier/*): every kind shares one table, and a tab
// the kind does not have (Products for a labour supplier …) opens the Dashboard.
const SUPPLIER = {
  home: 'SupplierHome',
  base: '/supplier',
  tabs: {
    '/supplier': 'SupplierHomeTab',
    '/supplier/products': 'SupplierProductsTab',
    '/supplier/orders': 'SupplierOrdersTab',
    '/supplier/requests': 'SupplierRequestsTab',
    '/supplier/material-requests': 'SupplierRequestsTab',
    '/supplier/equipment': 'SupplierInventoryTab',
    '/supplier/equipment-assignments': 'SupplierAssignmentsTab',
    '/supplier/labor-services': 'SupplierLabourServicesTab',
    '/supplier/workers': 'SupplierLabourServicesTab',
    '/supplier/assignments': 'SupplierLabourAssignmentsTab',
    '/supplier/attendance': 'SupplierLabourAssignmentsTab',
  },
  screens: {
    '/supplier/find-clients': 'SupplierFindClients',
    '/supplier/my-projects': 'SupplierMyProjects',
    '/supplier/profile': 'SupplierProfile',
  },
}

const ROLES = {
  OWNER: {
    home: 'OwnerHome',
    base: '/owner',
    tabs: {
      '/owner': 'OwnerHomeTab',
      '/owner/projects': 'OwnerProjectsTab',
      '/owner/buy-sell': 'OwnerShopTab',
      '/owner/profile': 'OwnerProfileTab',
    },
    screens: {},
  },
  CONTRACTOR: {
    home: 'ContractorHome',
    base: '/contractor',
    tabs: {
      '/contractor': 'ContractorHomeTab',
      '/contractor/projects': 'ContractorProjectsTab',
      '/contractor/requests': 'ContractorRequestsTab',
      '/contractor/my-site-engineers': 'ContractorPartnersTab',
    },
    screens: {
      '/contractor/find-clients': 'FindClients',
      '/contractor/profile-settings': 'BuilderProfileSettings',
      '/contractor/portfolio': 'BuilderPortfolio',
    },
    // Builder pages that are sections of the More tab (ContractorMoreScreen).
    moreSections: {
      '/contractor/buy-sell': 'shop',
      '/contractor/product-catalog': 'catalog',
    },
  },
  ENGINEER: {
    home: 'EngineerHome',
    base: '/engineer',
    tabs: {
      '/engineer': 'EngineerHomeTab',
      '/engineer/my-projects': 'EngineerProjectsTab',
      '/engineer/my-supplies': 'EngineerSuppliersTab',
      '/engineer/find-opportunities': 'EngineerJobsTab',
    },
    screens: {
      '/engineer/profile': 'EngineerProfile',
      '/engineer/store': 'EngineerMaterialStore',
      '/engineer/store-requests': 'EngineerMaterialStore',
      '/engineer/orders': 'EngineerPurchaseOrders',
      '/engineer/daily-logs': 'EngineerSiteLog',
    },
  },
  SUPPLIER,
  SUPPLIER_EQUIPMENT: SUPPLIER,
  SUPPLIER_LABOUR: SUPPLIER,
}

const routesFor = (roleKey) => ROLES[roleKey] || ROLES.OWNER
const hasTab = (roleKey, tab) => (TAB_CONFIGS[roleKey] || []).some((config) => config.name === tab)

/** The web path for the open tab, sent to Viswa as current_page. */
export function viswaCurrentPage(roleKey, currentTab) {
  const routes = routesFor(roleKey)
  const match = Object.entries(routes.tabs).find(([, tab]) => tab === currentTab)
  return match ? match[0] : routes.base
}

/** Open the app screen for a web path from one of Viswa's answer buttons. */
export function openViswaPath(navigation, roleKey, path) {
  const routes = routesFor(roleKey)
  const [rawPath, query = ''] = String(path || '').split('#')[0].split('?')
  const clean = rawPath.replace(/\/+$/, '') || routes.base
  // A plain parse: React Native's URLSearchParams has lacked get() in some versions.
  const queryValue = (name) => (query.split('&').map((pair) => pair.split('=')).find(([key]) => key === name) || [])[1]
  const homeTab = (TAB_CONFIGS[roleKey] || [])[0]?.name
  const openTab = (tab, tabParams) => navigation.navigate(routes.home, {
    screen: hasTab(roleKey, tab) ? tab : homeTab,
    ...(tabParams && hasTab(roleKey, tab) ? { params: tabParams } : {}),
  })

  // Pages every role reaches the same way.
  if (clean === '/contact-us') return Linking.openURL(`mailto:${SUPPORT_EMAIL}`)
  if (clean === '/estimate') return navigation.navigate('Estimate')
  if (/\/messages$/.test(clean)) return navigation.navigate('Messages')
  if (/\/notifications$/.test(clean)) return navigation.navigate('Notifications')

  // A House Owner's project, optionally on one tab (/owner/projects/12/requests).
  const project = clean.match(/^\/owner\/projects\/(\d+)(?:\/([\w-]+))?/)
  if (project && roleKey === 'OWNER') {
    return navigation.navigate('OwnerProject', { projectId: Number(project[1]), ...(project[2] ? { tab: project[2] } : {}) })
  }

  if (routes.screens?.[clean]) return navigation.navigate(routes.screens[clean])
  if (routes.moreSections?.[clean]) return openTab('ContractorMoreTab', { section: routes.moreSections[clean] })
  // Builder: /contractor/requests?tab=supplier opens the Supplier Requests tab.
  if (clean === '/contractor/requests') return openTab('ContractorRequestsTab', { tab: queryValue('tab') === 'supplier' ? 'supplier' : 'owner' })
  return openTab(routes.tabs[clean] || homeTab)
}
