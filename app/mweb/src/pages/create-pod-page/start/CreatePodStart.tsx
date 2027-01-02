import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../../i18n/useTranslation';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod/create-pod.types';
import { CREATE_POD_RECENT_PODS } from '../queries';
import StartCategoryGrid from './StartCategoryGrid';
import StartRepeatList, { type RecentPod } from './StartRepeatList';

const NO_ICONS: CreatePodCategoryIcon[] = [];

/** The few host categories offered as quick starts; the rest are on What. */
const CATEGORY_LIMIT = 6;

interface Props {
  hostCategories: readonly CreatePodHostCategory[];
  categoryIcons?: CreatePodCategoryIcon[];
  /** Host Again on one of the host's own pods. */
  onRepeat: (podId: string) => void;
  /** Open the stepper with this category already picked on What. */
  onCategory: (categoryKey: string) => void;
  onScratch: () => void;
}

/**
 * "How do you want to start?" — a new pod's first screen: start from scratch,
 * repeat one of the host's latest pods (Host Again, which opens on the date),
 * or start from one of their categories. Nothing is saved until the host
 * picks. Past pods that cannot be read say so and leave the other starts
 * open. Native twin: CreatePodStart.
 */
export default function CreatePodStart({ hostCategories, categoryIcons = NO_ICONS, onRepeat, onCategory, onScratch }: Readonly<Props>) {
  const { t } = useTranslation();
  const recent = useQuery<{ myHostPodsTable: { rows: RecentPod[] } }>(CREATE_POD_RECENT_PODS, { fetchPolicy: 'cache-and-network' });
  const pods = recent.data?.myHostPodsTable.rows ?? [];
  const categories = hostCategories.slice(0, CATEGORY_LIMIT);
  // The latest pod is the one usually repeated; the others wait behind a tap.
  const [allPods, setAllPods] = useState(false);

  return (
    <Stack data-testid="create-pod-start" spacing={2.5}>
      <Stack spacing={0.5}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
          {t('mweb.createPod.start.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('mweb.createPod.start.subtitle')}
        </Typography>
      </Stack>
      <DuncitButton
        data-testid="create-pod-start-scratch"
        variant="contained"
        size="large"
        fullWidth
        startIcon={<AddIcon />}
        onClick={onScratch}
      >
        {t('mweb.createPod.start.scratch')}
      </DuncitButton>
      {recent.loading && !recent.data ? <Skeleton data-testid="create-pod-start-loading" variant="rounded" height={72} /> : null}
      {recent.error ? (
        <Alert data-testid="create-pod-start-error" severity="warning">
          {t('mweb.createPod.start.recentFailed')}
        </Alert>
      ) : null}
      {pods.length > 0 ? (
        <Stack spacing={1} component="section" aria-labelledby="create-pod-start-repeat">
          <Typography id="create-pod-start-repeat" variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
            {t('mweb.createPod.start.repeatTitle')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.createPod.start.repeatHint')}
          </Typography>
          <StartRepeatList pods={allPods ? pods : pods.slice(0, 1)} onRepeat={onRepeat} />
          {pods.length > 1 ? (
            <DuncitButton
              data-testid="create-pod-start-more"
              variant="text"
              aria-expanded={allPods}
              endIcon={allPods ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setAllPods((value) => !value)}
              sx={{ alignSelf: 'center', minHeight: 44 }}
            >
              {t(allPods ? 'mweb.createPod.start.showLess' : 'mweb.createPod.start.showMore')}
            </DuncitButton>
          ) : null}
        </Stack>
      ) : null}
      {categories.length > 0 ? (
        <Stack spacing={1} component="section" aria-labelledby="create-pod-start-categories">
          <Typography id="create-pod-start-categories" variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
            {t('mweb.createPod.start.categoriesTitle')}
          </Typography>
          <StartCategoryGrid categories={categories} categoryIcons={categoryIcons} onPick={onCategory} />
        </Stack>
      ) : null}
    </Stack>
  );
}
