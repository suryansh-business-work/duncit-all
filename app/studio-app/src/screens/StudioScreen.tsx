import type { PartnerStudioMode } from '@duncit/utils';
import { Text } from 'tamagui';

import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { StudioEmailGateNotice } from '@/components/studio-options/StudioEmailGateNotice';
import { StudioOptionsList } from '@/components/studio-options/StudioOptionsList';
import { StudioSearchField } from '@/components/studio-options/StudioSearchField';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { useStudioAppMenu } from '@/studio/menu/useStudioAppMenu';
import { currentStudio } from '@studio/variant/currentStudio';

/** The studio's options, grouped and searchable, with its email lock. */
function StudioOptions({ mode }: Readonly<{ mode: PartnerStudioMode }>) {
  const menu = useStudioAppMenu(mode);
  const emailGate = useStudioEmailGate();
  const { t } = useTranslation();
  const locked = !!useMe().data?.me && emailGate.blocks(mode);
  if (locked) return <StudioEmailGateNotice onVerify={emailGate.verifyEmail} />;
  return (
    <>
      {mode === 'VENUE' ? (
        <Text testID="studio-venue-hint" fontSize={12} color="$muted">
          {t('mweb.studioOptions.selectVenueHint')}
        </Text>
      ) : null}
      <StudioSearchField value={menu.query} onChange={menu.setQuery} />
      <StudioOptionsList
        mode={mode}
        sections={menu.sections}
        results={menu.results}
        searching={menu.searching}
        query={menu.query}
        countFor={menu.countFor}
        recentShown={menu.recentShown}
        onToggleRecent={menu.toggleRecent}
        onOpen={menu.open}
      />
    </>
  );
}

/**
 * Every option of this app's studio, grouped and searchable exactly as on the
 * Duncit app's Options screen for it and the Partner console's sidebar — the
 * same rows, the same red counts, the same Help, Gig Jobs and Earn sections,
 * the same "verify your email first" lock — without the switch to other
 * studios. Gig Jobs has no studio, so it has no Studio tab (see tabsFor).
 */
export function StudioScreen() {
  const { mode } = currentStudio();
  return (
    <StudioTabScreen testID="studio-options-screen">
      {mode ? <StudioOptions mode={mode} /> : null}
    </StudioTabScreen>
  );
}
