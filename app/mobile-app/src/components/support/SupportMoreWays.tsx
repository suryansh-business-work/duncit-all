import { YStack } from 'tamagui';
import { supportFlagReader, visibleSupportSections } from '@duncit/utils';

import { SettingsGroup } from '@/components/account/SettingsGroup';
import { SettingsRow } from '@/components/account/SettingsRow';
import { GroupLabel } from '@/components/GroupLabel';
import { usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';
import { SUPPORT_MORE_WAYS, type SupportSection } from './supportSections';

/** "More ways to reach us" — the non-chat support tools as rows of one card.
 * RN twin of mWeb's MoreWays. */
export function SupportMoreWays({
  onNavigate,
}: Readonly<{ onNavigate: (section: SupportSection) => void }>) {
  const { t } = useTranslation();
  // A row whose Support flag is off goes (SOS, Callback, Create ticket).
  const sections = visibleSupportSections(
    SUPPORT_MORE_WAYS,
    supportFlagReader(usePublicFeatureFlags()),
  );
  return (
    <YStack gap={8}>
      <GroupLabel title={t('mweb.supportHub.moreWaysToReachUs')} />
      <SettingsGroup>
        {sections.map((section) => (
          <SettingsRow
            key={section.key}
            testID={`support-more-${section.key}`}
            icon={section.icon}
            // Sections added since rule 38 carry keys; the older literals still render.
            title={section.titleKey ? t(section.titleKey) : section.title}
            subtitle={section.hintKey ? t(section.hintKey) : undefined}
            onPress={() => onNavigate(section)}
          />
        ))}
      </SettingsGroup>
    </YStack>
  );
}
