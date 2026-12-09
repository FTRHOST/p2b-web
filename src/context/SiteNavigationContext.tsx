import { createContext, useContext } from 'react';
import { defaultNavItems } from '../data/defaultNav';
import { DEFAULT_TARIF_ITEMS } from '../data/tarifDefaults';
import { CmsNavItem, SiteSettings, TarifItem } from '../types/cms';

export interface SiteNavigationContextValue {
  navItems: CmsNavItem[];
  tarifItems: TarifItem[];
  settings?: SiteSettings;
  onNavigateTarget?: (target: string) => void;
}

export const SiteNavigationContext = createContext<SiteNavigationContextValue>({
  navItems: defaultNavItems,
  tarifItems: DEFAULT_TARIF_ITEMS,
  settings: undefined,
  onNavigateTarget: undefined,
});

export function useSiteNavigation(): SiteNavigationContextValue {
  return useContext(SiteNavigationContext);
}
