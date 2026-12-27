import { Link as RouterLink } from 'react-router';
import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { PetPodRow } from '../../../components/PetPodRow';
import { STORE_PET_PODS } from '../../../graphql/pods';
import { logFailure } from '../../../lib/log';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { SPLIT_SX } from '../../../theme/layout';
import type { SectionProps } from './types';

const SHOWN = 3;

/** PET_PODS: the next few pet pods beside their heading; while none is coming up, the last few that were. Hidden when there are neither. */
export function PetPodsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const { data, error } = useQuery(STORE_PET_PODS, { variables: { limit: SHOWN } });
  useEffect(() => {
    if (error) logFailure('home', 'storePetPods')(error);
  }, [error]);
  const pods = data?.storePetPods ?? [];
  if (pods.length === 0) return null;
  const title = section.title || t('ecommStore.pods.title');
  return (
    <Box component="section" aria-label={title} sx={SPLIT_SX}>
      <Box>
        <Typography variant="h2">{title}</Typography>
        <Typography color="text.secondary" sx={{ mt: '16px', fontSize: '1.125rem', maxWidth: '24em' }}>
          {section.subtitle || t('ecommStore.pods.pitch')}
        </Typography>
        {pods[0].ended ? <Typography sx={{ mt: '12px', maxWidth: '26em' }}>{t('ecommStore.pods.pastNote')}</Typography> : null}
        <DuncitButton component={RouterLink} to={paths.petPods} variant="outlined" size="large" sx={{ mt: '24px' }}>
          {t('ecommStore.pods.seeAll')}
        </DuncitButton>
      </Box>
      <div>
        {pods.map((pod) => (
          <PetPodRow key={pod.id} pod={pod} />
        ))}
      </div>
    </Box>
  );
}
