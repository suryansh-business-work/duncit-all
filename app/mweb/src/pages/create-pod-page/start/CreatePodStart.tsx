import { useQuery } from '@apollo/client/react';
import { Alert, ButtonBase, Chip, Skeleton, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import RepeatIcon from '@mui/icons-material/Repeat';
import { DuncitButton } from '@duncit/buttons';
import { categoryTileName, formatStatementMoney, hostCategoryKeyOf } from '@duncit/utils';
import { usePricing } from '../../../hooks/usePricing';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import type { CreatePodHostCategory } from '../create-pod/create-pod.types';
import { CREATE_POD_RECENT_PODS } from '../queries';

/** The few host categories offered as quick starts; the rest are on What. */
const CATEGORY_LIMIT = 6;

interface RecentPod {
  id: string;
  pod_title: string;
  no_of_spots: number;
  pod_amount: number;
  pod_type: string;
}

interface Props {
  hostCategories: readonly CreatePodHostCategory[];
  /** Host Again on one of the host's own pods. */
  onRepeat: (podId: string) => void;
  /** Open the stepper with this category already picked on What. */
  onCategory: (categoryKey: string) => void;
  onScratch: () => void;
}

/**
 * "How do you want to start?" — a new pod's first screen: repeat one of the
 * host's latest pods (Host Again, which opens on the date), start from one of
 * their categories, or start from scratch. Nothing is saved until the host
 * picks. Past pods that cannot be read say so and leave the other starts
 * open. Native twin: CreatePodStart.
 */
export default function CreatePodStart({ hostCategories, onRepeat, onCategory, onScratch }: Readonly<Props>) {
  const { t } = useTranslation();
  const { currency } = usePricing();
  const recent = useQuery<{ myHostPodsTable: { rows: RecentPod[] } }>(CREATE_POD_RECENT_PODS, { fetchPolicy: 'cache-and-network' });
  const pods = recent.data?.myHostPodsTable.rows ?? [];
  const categories = hostCategories.slice(0, CATEGORY_LIMIT);
  const podLine = (pod: RecentPod) =>
    [
      t('mweb.createPod.start.spots', { count: pod.no_of_spots }),
      pod.pod_type === 'FREE' ? t('mweb.createPod.summaryFree') : formatStatementMoney(pod.pod_amount, currency),
    ].join(' · ');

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
      {recent.loading && !recent.data ? <Skeleton data-testid="create-pod-start-loading" variant="rounded" height={72} /> : null}
      {recent.error ? (
        <Alert data-testid="create-pod-start-error" severity="warning">
          {t('mweb.createPod.start.recentFailed')}
        </Alert>
      ) : null}
      {pods.length > 0 ? (
        <Stack spacing={1} component="section" aria-labelledby="create-pod-start-repeat">
          <Typography id="create-pod-start-repeat" variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('mweb.createPod.start.repeatTitle')}
          </Typography>
          {pods.map((pod) => (
            <ButtonBase
              key={pod.id}
              data-testid={`create-pod-start-repeat-${pod.id}`}
              onClick={() => onRepeat(pod.id)}
              sx={{ ...SURFACE_SX, p: 1.5, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 2 }}
            >
              <RepeatIcon color="primary" aria-hidden />
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 600 }}>
                  {pod.pod_title}
                </Typography>
                <Typography noWrap variant="caption" sx={{ color: 'text.secondary' }}>
                  {podLine(pod)}
                </Typography>
              </Stack>
              <ChevronRightIcon sx={{ color: 'text.secondary' }} aria-hidden />
            </ButtonBase>
          ))}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.createPod.start.repeatHint')}
          </Typography>
        </Stack>
      ) : null}
      {categories.length > 0 ? (
        <Stack spacing={1} component="section" aria-labelledby="create-pod-start-categories">
          <Typography id="create-pod-start-categories" variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('mweb.createPod.start.categoriesTitle')}
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {categories.map((category) => {
              const key = hostCategoryKeyOf(category);
              return (
                <Chip
                  key={key}
                  data-testid={`create-pod-start-category-${key}`}
                  label={categoryTileName(category)}
                  variant="outlined"
                  onClick={() => onCategory(key)}
                />
              );
            })}
          </Stack>
        </Stack>
      ) : null}
      <DuncitButton data-testid="create-pod-start-scratch" variant="outlined" size="large" fullWidth onClick={onScratch}>
        {t('mweb.createPod.start.scratch')}
      </DuncitButton>
    </Stack>
  );
}
