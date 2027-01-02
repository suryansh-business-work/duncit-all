import type { ReactNode } from 'react';
import {
  profileMenuSections,
  profileSectionSubtitleKeys,
  type ProfileMenuFlags,
  type ProfileMenuSectionId,
} from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import MenuRow from './MenuRow';
import MenuSection from './MenuSection';
import PoliciesSection from './PoliciesSection';
import LoyaltyMenuSection from './loyalty/LoyaltyMenuSection';
import { profileIcon } from './profileIcons';
import { SECTION_ICONS, menuEntry } from './profileSections';

export interface MenuSectionsProps {
  flags: ProfileMenuFlags;
  publicPolicies: { id: string; slug: string; title: string }[];
  policiesLoading: boolean;
  policiesOpen: boolean;
  setPoliciesOpen: (fn: (v: boolean) => boolean) => void;
  onNavigate: (to: string) => void;
}

/**
 * The five collapsible section cards — Explore & Community, Work & Earnings,
 * Shopping & Orders, Account & Preferences, Support & Legal. What each lists
 * (and the flag that hides a row) is the shared `profileMenuSections`; the
 * Support card adds the Policies list (the mode and colour theme live in the
 * Appearance card above Log out). Native twin: Sidebar/SidebarSections.
 */
export default function MenuSections({
  flags,
  publicPolicies,
  policiesLoading,
  policiesOpen,
  setPoliciesOpen,
  onNavigate,
}: Readonly<MenuSectionsProps>) {
  const { t } = useTranslation();
  const showPolicies = policiesLoading || publicPolicies.length > 0;

  const extras: Partial<Record<ProfileMenuSectionId, { labels: string[]; rows: ReactNode[] }>> = {
    support: {
      labels: showPolicies ? [t('mweb.common.policies')] : [],
      rows: [
        showPolicies ? (
          <PoliciesSection
            key="policies"
            loading={policiesLoading}
            publicPolicies={publicPolicies}
            policiesOpen={policiesOpen}
            setPoliciesOpen={setPoliciesOpen}
          />
        ) : null,
      ],
    },
  };

  const sections = profileMenuSections(flags).map((section) => {
    const extra = extras[section.id];
    const subtitle = [...profileSectionSubtitleKeys(section.items).map((key) => t(key)), ...(extra?.labels ?? [])];
    const card = {
      id: section.id,
      icon: SECTION_ICONS[section.id],
      title: t(section.titleKey),
      subtitle: subtitle.join(', '),
    };
    const rows = section.items.map((item) => {
      const entry = menuEntry(item.key, t);
      return (
        <MenuRow
          key={entry.key}
          testId={`sidebar-item-${entry.key}`}
          icon={profileIcon(entry.icon)}
          label={entry.label}
          badge={entry.badge}
          onClick={() => onNavigate(entry.to)}
        />
      );
    });
    if (section.id === 'loyalty') {
      return (
        <LoyaltyMenuSection key={section.id} {...card} items={section.items.map((i) => i.key)}>
          {rows}
        </LoyaltyMenuSection>
      );
    }
    return (
      <MenuSection key={section.id} {...card}>
        {rows}
        {extra?.rows}
      </MenuSection>
    );
  });
  return <>{sections}</>;
}
