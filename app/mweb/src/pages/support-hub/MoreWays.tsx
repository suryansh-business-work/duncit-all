import { Stack } from '@mui/material';
import GroupLabel from '../../components/GroupLabel';
import SettingsGroup from '../account-page/SettingsGroup';
import SettingsRow from '../account-page/SettingsRow';
import type { SupportSection } from './sections';
import { useTranslation } from '../../i18n/useTranslation';

/** "More ways to reach us" — the non-chat support tools as rows of one card.
 * Native twin: components/support/SupportMoreWays. */
export default function MoreWays({ sections }: Readonly<{ sections: SupportSection[] }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="support-more-ways" spacing={1}>
      <GroupLabel testId="support-more-ways-header" title={t('mweb.supportHub.moreWaysToReachUs')} />
      <SettingsGroup>
        {sections.map(({ key, path, label, labelKey, hintKey, Icon }) => (
          <SettingsRow
            key={key}
            testId={`support-more-${key}`}
            icon={<Icon />}
            // Sections added since rule 38 carry keys; the older literals still render.
            title={labelKey ? t(labelKey) : label}
            subtitle={hintKey ? t(hintKey) : undefined}
            to={path}
          />
        ))}
      </SettingsGroup>
    </Stack>
  );
}
