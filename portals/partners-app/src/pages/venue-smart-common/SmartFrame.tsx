import { Fragment, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { FOOD_OWNER_VENUES } from '@duncit/venue-food';
import { parseApiError } from '@duncit/utils';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import VenueStudioBody from '../../components/venue/VenueStudioBody';
import VenuePlanLock from './VenuePlanLock';

interface Props {
  title: string;
  hint: string;
  /** The page's test-id root: `<id>-page`, `<id>-venues-error`. */
  testId: string;
  /** The page's tool for the selected venue. */
  children: (venueId: string) => ReactNode;
}

/** A Venue Smart page on the console: the studio header, then the venue picker over the tool for the picked venue. */
export default function SmartFrame({ title, hint, testId, children }: Readonly<Props>) {
  const { data, loading, error } = useQuery(FOOD_OWNER_VENUES, { fetchPolicy: 'cache-and-network' });
  const errorAlert = error ? (
    <Alert severity="error" data-testid={`${testId}-venues-error`}>
      {parseApiError(error)}
    </Alert>
  ) : null;
  return (
    <Stack spacing={2.5} sx={{ width: '100%' }} data-testid={`${testId}-page`}>
      <StudioPageHeader title={title} hint={hint} />
      <VenueStudioBody venues={data?.myVenues} loading={loading} errorAlert={errorAlert}>
        {(venue) => (
          <Fragment key={venue.id}>
            <VenuePlanLock venueId={venue.id} tool={testId}>
              {children(venue.id)}
            </VenuePlanLock>
          </Fragment>
        )}
      </VenueStudioBody>
    </Stack>
  );
}
