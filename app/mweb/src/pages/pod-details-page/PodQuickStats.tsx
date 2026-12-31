import { Box, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  spotsTaken: number;
  spotsTotal: number;
  /** The pod is over: no spot can be booked, so it says how many joined. */
  isExpired?: boolean;
}

/** A spot count this low is worth a second look before booking. */
const FEW_SPOTS = 3;

/**
 * How full the pod is, in one line of its ticket: who is going and the spots
 * left, which turn amber when only a few remain.
 *
 * Once the pod is over it says who joined out of the capacity — just the count
 * when the pod had no limit, where "1 of 1" would be a lie. Native twin:
 * PodQuickStats.
 */
export default function PodQuickStats({ spotsTaken, spotsTotal, isExpired = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasSpots = spotsTotal > 0;
  const remaining = Math.max(spotsTotal - spotsTaken, 0);
  const joined = hasSpots
    ? t('mweb.podDetails.joinedOfCapacity', { vars: { count: spotsTaken, total: spotsTaken + remaining } })
    : spotsTaken;
  const left =
    remaining === 1 ? t('mweb.home.spotsLeftOne') : t('mweb.home.spotsLeftMany', { count: remaining });

  return (
    <Typography
      data-testid="pod-quick-stats"
      data-tour="pod-spots"
      sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px' }}
    >
      {isExpired ? (
        <span data-testid="pod-info-joined-stat">
          {t('mweb.podDetails.joinedStat')} {joined}
        </span>
      ) : (
        <>
          <span data-testid="pod-info-attendees-stat">
            {t('mweb.podDetails.attendeesGoingNoTotal', { vars: { count: spotsTaken } })}
          </span>
          {hasSpots && (
            <>
              {' · '}
              <Box
                component="span"
                data-testid="pod-info-spots-left-stat"
                sx={{ color: remaining <= FEW_SPOTS ? 'warning.main' : undefined }}
              >
                {left}
              </Box>
            </>
          )}
        </>
      )}
    </Typography>
  );
}
