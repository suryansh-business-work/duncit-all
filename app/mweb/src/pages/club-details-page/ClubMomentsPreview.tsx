import { useState } from 'react';
import { Box } from '@mui/material';
import { ScrollRail } from '@duncit/ui';
import SectionHeader from '../../components/SectionHeader';
import MomentTile from '../../components/moments/MomentTile';
import MomentLightbox from '../../components/moments/MomentLightbox';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  moments: Array<{ url: string; type: string }>;
  onSeeAll: () => void;
}

/** A rail of the club's newest moments under its pods; See all opens the tab. */
export default function ClubMomentsPreview({ moments, onSeeAll }: Readonly<Props>) {
  const { t } = useTranslation();
  const [active, setActive] = useState<number | null>(null);
  if (moments.length === 0) return null;

  return (
    <Box data-testid="club-moments-preview">
      <SectionHeader
        testId="club-moments-preview-header"
        actionTestId="club-moments-preview-all"
        title={t('mweb.clubDetailsPage.moments')}
        actionLabel={t('mweb.home.seeAll')}
        onAction={onSeeAll}
      />
      <ScrollRail testId="club-moments-preview-rail" gap={1.5} sx={{ pt: 1.25 }}>
        {moments.slice(0, 6).map((moment, index) => (
          <Box key={moment.url} sx={{ width: 160, flex: '0 0 auto' }}>
            <MomentTile
              url={moment.url}
              type={moment.type}
              aspect="1 / 1"
              index={index}
              total={moments.length}
              onClick={() => setActive(index)}
            />
          </Box>
        ))}
      </ScrollRail>
      <MomentLightbox moments={moments} index={active} onClose={() => setActive(null)} onIndexChange={setActive} />
    </Box>
  );
}
