import {
  Mic,
  LayoutDashboard,
  BookOpen,
  Users,
  Truck,
  ArrowLeftRight,
  Package,
  TrendingUp,
  FileText,
  Landmark,
  Settings,
} from 'lucide-react';
import { ROUTES } from '../utils/constants';

/**
 * Single source of truth for Registered User navigation items (11 items in Phase 4 order).
 */
export const NAV_GROUPS = [
  {
    id: 'primary',
    labelKey: 'nav.primaryGroup',
    items: [
      {
        id: 'assistant',
        path: ROUTES.ASSISTANT,
        labelKey: 'nav.assistant',
        icon: Mic,
        isPrimaryDestination: true,
      },
      {
        id: 'dashboard',
        path: ROUTES.DASHBOARD,
        labelKey: 'nav.dashboard',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: 'operations',
    labelKey: 'nav.operationsGroup',
    items: [
      {
        id: 'khata',
        path: ROUTES.KHATA,
        labelKey: 'nav.khata',
        icon: BookOpen,
      },
      {
        id: 'customers',
        path: ROUTES.CUSTOMERS,
        labelKey: 'nav.customers',
        icon: Users,
      },
      {
        id: 'suppliers',
        path: ROUTES.SUPPLIERS,
        labelKey: 'nav.suppliers',
        icon: Truck,
      },
      {
        id: 'transactions',
        path: ROUTES.TRANSACTIONS,
        labelKey: 'nav.transactions',
        icon: ArrowLeftRight,
      },
      {
        id: 'products',
        path: ROUTES.PRODUCTS,
        labelKey: 'nav.products',
        icon: Package,
      },
    ],
  },
  {
    id: 'tools',
    labelKey: 'nav.toolsGroup',
    items: [
      {
        id: 'insights',
        path: ROUTES.INSIGHTS,
        labelKey: 'nav.insights',
        icon: TrendingUp,
      },
      {
        id: 'invoices',
        path: ROUTES.INVOICES,
        labelKey: 'nav.invoices',
        icon: FileText,
      },
      {
        id: 'schemes',
        path: ROUTES.SCHEMES,
        labelKey: 'nav.schemes',
        icon: Landmark,
      },
      {
        id: 'settings',
        path: ROUTES.SETTINGS,
        labelKey: 'nav.settings',
        icon: Settings,
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export const MOBILE_PRIMARY_NAV_IDS = ['assistant', 'dashboard', 'khata'];
