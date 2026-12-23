import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useTabParamValue } from '@duncit/tabs';
import { useReputationCopy, VenueSmartReputation, type GoogleReturn } from '@duncit/venue-smart/reputation';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';

/** Google's sign-in comes back here with `?google=connected|failed|cancelled` (and `?error=` on a failure). */
function useGoogleReturnParams(): GoogleReturn {
  const [params, setParams] = useSearchParams();
  const result = params.get('google');
  const error = params.get('error');
  const onSeen = useCallback(
    () =>
      setParams(
        (current) => {
          const out = new URLSearchParams(current);
          out.delete('google');
          out.delete('error');
          return out;
        },
        { replace: true },
      ),
    [setParams],
  );
  return useMemo(() => ({ result, error, onSeen }), [result, error, onSeen]);
}

/** /venues/smart/reputation: Reviews & ratings for the picked venue (@duncit/venue-smart/reputation), its section in the URL. */
export default function VenueSmartReputationPage() {
  const { t } = useReputationCopy();
  const host = useVenueSmartHost();
  const sectionTab = useTabParamValue();
  const googleReturn = useGoogleReturnParams();
  return (
    <SmartFrame title={t('venueReputation.title')} hint={t('venueReputation.hint')} testId="venue-smart-reputation">
      {(venueId) => <VenueSmartReputation venueId={venueId} {...host} sectionTab={sectionTab} googleReturn={googleReturn} />}
    </SmartFrame>
  );
}
