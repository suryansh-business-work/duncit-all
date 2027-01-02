import type { ReactNode } from 'react';
import {
  profileMenuSections,
  profileSectionSubtitleKeys,
  type ProfileMenuFlags,
  type ProfileMenuSectionId,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import type { MenuRoute } from '@/navigation/types';
import { SECTION_ICONS, menuEntry } from './profileSections';
import { SidebarPolicies } from './SidebarPolicies';
import { SidebarRow } from './SidebarRow';
import { SidebarSection } from './SidebarSection';
import { LoyaltySidebarSection } from './loyalty/LoyaltySidebarSection';

interface PolicyLink {
  id: string;
  slug: string;
  title: string;
}

export interface SidebarSectionsProps {
  flags: ProfileMenuFlags;
  policies: PolicyLink[];
  policiesLoading: boolean;
  onSelectPolicy: (slug: string) => void;
  onNavigate: (route: MenuRoute) => void;
}

/**
 * The five collapsible section cards — Explore & Community, Work & Earnings,
 * Shopping & Orders, Account & Preferences, Support & Legal. What each lists
 * (and the flag that hides a row) is the shared `profileMenuSections`; the
 * Support card adds the Policies list (the mode and colour theme live in
 * SidebarAppearance, above Log out). mWeb twin: profile-drawer/MenuSections.
 */
export function SidebarSections({
  flags,
  policies,
  policiesLoading,
  onSelectPolicy,
  onNavigate,
}: Readonly<SidebarSectionsProps>) {
  const { t } = useTranslation();
  const showPolicies = policiesLoading || policies.length > 0;

  const extras: Partial<Record<ProfileMenuSectionId, { labels: string[]; rows: ReactNode[] }>> = {
    support: {
      labels: showPolicies ? [t('mweb.common.policies')] : [],
      rows: [
        showPolicies ? (
          <SidebarPolicies
            key="policies"
            policies={policies}
            loading={policiesLoading}
            onSelect={onSelectPolicy}
          />
        ) : null,
      ],
    },
  };

  const sections = profileMenuSections(flags).map((section) => {
    const extra = extras[section.id];
    const subtitle = [
      ...profileSectionSubtitleKeys(section.items).map((key) => t(key)),
      ...(extra?.labels ?? []),
    ];
    const card = {
      id: section.id,
      icon: SECTION_ICONS[section.id],
      title: t(section.titleKey),
      subtitle: subtitle.join(', '),
    };
    const rows = section.items.map((item) => {
      const entry = menuEntry(item.key, t);
      return (
        <SidebarRow
          key={entry.key}
          testID={`sidebar-item-${entry.key}`}
          icon={entry.icon}
          label={entry.label}
          badge={entry.badge}
          onPress={() => onNavigate(entry.route)}
        />
      );
    });
    if (section.id === 'loyalty') {
      return (
        <LoyaltySidebarSection key={section.id} {...card} items={section.items.map((i) => i.key)}>
          {rows}
        </LoyaltySidebarSection>
      );
    }
    return (
      <SidebarSection key={section.id} {...card}>
        {rows}
        {extra?.rows}
      </SidebarSection>
    );
  });
  return <>{sections}</>;
}
