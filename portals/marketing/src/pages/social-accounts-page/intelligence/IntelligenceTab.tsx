import { useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { SocialIntelLookupForm, type SocialIntelLookupValues } from '../social-intel-lookup-form';
import { SOCIAL_PROFILE_INTELLIGENCE, type SocialIntelligence, type SocialIntelPostFilter } from './intelligence.queries';
import ProfileSummary from './ProfileSummary';
import FindingsList from './FindingsList';
import PostsAnalysis from './PostsAnalysis';
import HealthPanel from './HealthPanel';
import IntelSettingsSection from './IntelSettingsSection';

/** Account health and the settings are a manager's — the same roles the server allows (socialIntel.resolver.ts). */
const MANAGERS = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);
const PAGE_SIZE = 10;

interface Lookup {
  values: SocialIntelLookupValues;
  filter: SocialIntelPostFilter;
  page: number;
}

function Section({ title, subtitle, children }: Readonly<{ title: string; subtitle: string; children: ReactNode }>) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {subtitle}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * Marketing › Social › Social Intelligence: look up any public Instagram
 * business or creator profile through Duncit's official Business Discovery
 * connection — profile, engagement, findings and every recent post analysed —
 * then the connected account's health and the reads' settings. Paging and
 * filtering re-read the stored profile, never Meta.
 */
export default function IntelligenceTab() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const isManager = (user?.roles ?? []).some((role) => MANAGERS.has(role));
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const { data, loading, error } = useQuery<{ marketingSocialProfileIntelligence: SocialIntelligence }>(SOCIAL_PROFILE_INTELLIGENCE, {
    skip: !lookup,
    variables: lookup
      ? {
          username: lookup.values.username,
          city: lookup.values.city || null,
          area: lookup.values.area || null,
          refresh: lookup.values.refresh,
          post_filter: lookup.filter,
          post_page: lookup.page,
          post_page_size: PAGE_SIZE,
        }
      : undefined,
    fetchPolicy: 'network-only',
  });
  const intel = data?.marketingSocialProfileIntelligence;
  // Paging or filtering after a fresh read re-reads the stored profile; only the lookup itself may ask Meta again.
  const move = (patch: Partial<Lookup>) => setLookup((current) => (current ? { ...current, ...patch, values: { ...current.values, refresh: false } } : current));
  const test = (handle: string) => setLookup({ values: { username: handle, city: '', area: '', refresh: true }, filter: 'ALL', page: 1 });

  return (
    <Stack spacing={2} data-testid="social-intel-tab">
      <Section title={t('marketing.socialIntel.lookupTitle')} subtitle={t('marketing.socialIntel.lookupSubtitle')}>
        <SocialIntelLookupForm busy={loading} onSubmit={(values) => setLookup({ values, filter: 'ALL', page: 1 })} />
        {loading && <LinearProgress sx={{ mt: 2 }} />}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {parseApiError(error)}
          </Alert>
        )}
        {intel && lookup && (
          <Stack spacing={2} sx={{ mt: 2 }}>
            <ProfileSummary intel={intel} />
            <FindingsList findings={intel.findings} />
            {intel.profile && (
              <>
                <Divider />
                <PostsAnalysis intel={intel} filter={lookup.filter} onFilter={(filter) => move({ filter, page: 1 })} onPage={(page) => move({ page })} />
              </>
            )}
          </Stack>
        )}
      </Section>
      {isManager && (
        <Section title={t('marketing.socialIntel.healthTitle')} subtitle={t('marketing.socialIntel.healthSubtitle')}>
          <HealthPanel onTest={test} testing={loading && lookup?.values.refresh === true} />
        </Section>
      )}
      {isManager && (
        <Section title={t('marketing.socialIntel.settingsTitle')} subtitle={t('marketing.socialIntel.settingsSubtitle')}>
          <IntelSettingsSection canEdit={isManager} />
        </Section>
      )}
    </Stack>
  );
}
