import { useMemo } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { crmShareOf } from '@duncit/utils';

import { Card } from '@/components/Card';
import { LocalTable } from '@/components/list-controls';
import { isLeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import type { Analytics } from './analytics.types';
import {
  cityFields,
  conversionFields,
  percentText,
  qualificationText,
  scoreText,
  topLeadFields,
} from './analyticsFields';
import { InfoRow } from './InfoRow';

type TopLead = Analytics['top_leads'][number];
type City = Analytics['cities'][number];
type Conversion = Analytics['conversion'][number];

const HIGHEST_FIRST = { field: 'score', dir: 'desc' } as const;
const searchTop = (row: TopLead) => `${row.name} ${row.city} ${row.classification_label}`;
const searchCity = (row: City) => row.city;
const searchConversion = (row: Conversion) => row.label;

function Hint({ children }: Readonly<{ children: string }>) {
  return (
    <Text color="$muted" fontSize="$2">
      {children}
    </Text>
  );
}

/** The highest-scored leads; a row opens its lead. */
function TopLeads({ rows }: Readonly<{ rows: readonly TopLead[] }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const fields = useMemo(() => topLeadFields(t), [t]);
  const title = t('crm.leadQualityAnalytics.topLeadsTitle');
  return (
    <Card title={title} testID="top-leads">
      <Hint>{t('crm.leadQualityAnalytics.topLeadsHint')}</Hint>
      <LocalTable
        id="crm-lead-quality-top-leads"
        label={title}
        rows={rows}
        fields={fields}
        values={{
          entity_type: (row) => t(`crmApp.kind.${row.entity_type}`),
          qualification: (row) => qualificationText(t, row.qualification),
        }}
        searchOf={searchTop}
        defaultSort={HIGHEST_FIRST}
        empty={t('crm.leadQualityAnalytics.noScores')}
        renderRow={(lead) => {
          const kind = lead.entity_type;
          const key = `${kind}:${lead.id}`;
          return (
            <InfoRow
              key={key}
              title={lead.name}
              details={[
                [t(`crmApp.kind.${kind}`), lead.city].filter(Boolean).join(' · '),
                [lead.classification_label, qualificationText(t, lead.qualification)]
                  .filter(Boolean)
                  .join(' · '),
              ]}
              value={t('crm.leadQualityAnalytics.scoreOutOf100', {
                vars: { score: scoreText(t, lead.score) },
              })}
              onPress={
                isLeadKind(kind)
                  ? () => navigation.navigate('LeadDetail', { kind, id: lead.id })
                  : undefined
              }
              testID={`top-leads-${key}`}
            />
          );
        }}
        testID="top-leads-table"
      />
    </Card>
  );
}

/** The cities with the most scored leads, and how many of theirs qualify. */
function Cities({ rows }: Readonly<{ rows: readonly City[] }>) {
  const { t } = useTranslation();
  const fields = useMemo(() => cityFields(t), [t]);
  const title = t('crm.leadQualityAnalytics.citiesTitle');
  const rate = (row: City) => percentText(t, crmShareOf(row.qualified, row.leads));
  return (
    <Card title={title} testID="cities">
      <Hint>{t('crm.leadQualityAnalytics.citiesHint')}</Hint>
      <LocalTable
        id="crm-lead-quality-cities"
        label={title}
        rows={rows}
        fields={fields}
        values={{ qualified_rate: rate }}
        searchOf={searchCity}
        empty={t('crm.leadQualityAnalytics.noCities')}
        renderRow={(city) => (
          <InfoRow
            key={city.city}
            title={city.city}
            details={[
              t('crmApp.analytics.cityDetail', {
                vars: {
                  leads: city.leads,
                  qualified: city.qualified,
                  score: scoreText(t, city.average_score),
                },
              }),
              `${t('crm.leadQualityAnalytics.qualifiedRate')}: ${rate(city)}`,
            ]}
            value={scoreText(t, city.average_score)}
            testID={`cities-${city.city}`}
          />
        )}
        testID="cities-table"
      />
    </Card>
  );
}

/** How many scored leads in each classification were won. */
function Conversions({ rows }: Readonly<{ rows: readonly Conversion[] }>) {
  const { t } = useTranslation();
  const fields = useMemo(() => conversionFields(t), [t]);
  const title = t('crm.leadQualityAnalytics.conversionTitle');
  return (
    <Card title={title} testID="conversion">
      <Hint>{t('crm.leadQualityAnalytics.conversionHint')}</Hint>
      <LocalTable
        id="crm-lead-quality-conversion"
        label={title}
        rows={rows}
        fields={fields}
        values={{ conversion_rate: (row) => percentText(t, row.conversion_rate) }}
        searchOf={searchConversion}
        empty={t('crm.leadQualityAnalytics.noScores')}
        renderRow={(row) => (
          <InfoRow
            key={row.classification}
            title={row.label}
            details={[
              t('crmApp.analytics.conversionDetail', { vars: { leads: row.leads, won: row.won } }),
            ]}
            value={percentText(t, row.conversion_rate)}
            testID={`conversion-${row.classification}`}
          />
        )}
        testID="conversion-table"
      />
    </Card>
  );
}

/** The portal's three tables: top leads (opens the lead), cities, and conversion by classification. */
export function QualityLists({ data }: Readonly<{ data: Analytics }>) {
  return (
    <>
      <TopLeads rows={data.top_leads} />
      <Cities rows={data.cities} />
      <Conversions rows={data.conversion} />
    </>
  );
}
