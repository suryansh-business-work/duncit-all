import { Stack } from '@mui/material';
import { CrmStatusChip, OnboardingStatusChip, ReadinessChip, ReadinessScale, ResearchStatusChip, ScoreChip, strategicFallbackT as t, TypeChip } from '@duncit/strategic-network';
import type { StrategicCrmStatus, StrategicOnboardingStatus, StrategicPricing, StrategicResearchStatus, StrategicType } from '@duncit/gql-types';
import { clusterPins, strategicCapacityText, strategicDistanceText, strategicPriceLines, strategicRouteText, strategicScoreTone, strategicWebUrl, strategicWhatsappUrl } from '@duncit/utils';
import { defineDemo, defineDemos } from '../types';

interface ChipsMock {
  type: StrategicType;
  crm: StrategicCrmStatus;
  onboarding: StrategicOnboardingStatus;
  research: StrategicResearchStatus;
  compatibility: number | null;
}

interface PartnerMock {
  distance_km: number | null;
  approximate: boolean;
  driving: { distance_km: number; minutes: number } | null;
  pricing: StrategicPricing;
  capacity: { min: number | null; max: number | null };
}

interface PinsMock {
  gap: number;
  pins: Array<{ id: string; x: number; y: number }>;
}

export default defineDemos('strategic-network', [
  defineDemo<ChipsMock>({
    id: 'chips',
    title: 'Every status, worded and coloured once',
    note: 'Set compatibility to null: a pair nobody scored says so instead of showing 0.',
    mock: { type: 'VENUE', crm: 'NEW', onboarding: 'NOT_ONBOARDED', research: 'COMPLETED', compatibility: 72 },
    render: (mock) => (
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <TypeChip type={mock.type} />
        <CrmStatusChip status={mock.crm} />
        <OnboardingStatusChip status={mock.onboarding} />
        <ResearchStatusChip status={mock.research} />
        <ScoreChip label={t('strategic.anchor.compatibility')} score={mock.compatibility} />
      </Stack>
    ),
    compute: (mock) => ({ 'Score colour': strategicScoreTone(mock.compatibility) }),
  }),
  defineDemo<PartnerMock>({
    id: 'partner-facts',
    title: 'What is known about a partner, in words',
    note: 'Set driving to null or clear a price: what nobody stated is never shown as 0.',
    mock: {
      distance_km: 0.85,
      approximate: false,
      driving: { distance_km: 1.9, minutes: 7 },
      pricing: { ticket_price: null, per_person_price: 450, session_cost: null, hourly_charge: 1200, minimum_spend: null, budget_max: null },
      capacity: { min: 10, max: 40 },
    },
    compute: (mock) => ({
      'Straight line': strategicDistanceText(t, mock.distance_km, mock.approximate),
      'By road': strategicRouteText(t, mock.driving),
      Prices: strategicPriceLines(t, mock.pricing),
      Capacity: strategicCapacityText(t, mock.capacity),
    }),
  }),
  defineDemo<PinsMock>({
    id: 'pins',
    title: 'Pins too close to press become one',
    note: 'Lower the gap to 5 to pull them apart.',
    mock: { gap: 30, pins: [{ id: 'cafe', x: 100, y: 100 }, { id: 'studio', x: 112, y: 104 }, { id: 'hall', x: 220, y: 80 }] },
    compute: (mock) => ({ Pins: clusterPins(mock.pins.map((pin) => ({ ...pin, item: pin.id })), mock.gap).map((pin) => pin.items.join(' + ')) }),
  }),
  defineDemo<{ level: number }>({
    id: 'readiness',
    title: 'Zone readiness on twelve shades',
    note: 'Set the level from 1 to 12: the chip and the ringed step follow, red to yellow to green.',
    mock: { level: 7 },
    render: (mock) => (
      <Stack sx={{ gap: 2 }}>
        <ReadinessChip level={mock.level} />
        <ReadinessScale level={mock.level} />
      </Stack>
    ),
  }),
  defineDemo<{ whatsapp: string; website: string }>({
    id: 'links',
    title: 'Links made from a contact',
    note: 'Type javascript:alert(1) as the website: it is never turned into a link.',
    mock: { whatsapp: '090000 00001', website: 'https://claycafe.example.com' },
    compute: (mock) => ({ WhatsApp: strategicWhatsappUrl(mock.whatsapp) || 'no link', Website: strategicWebUrl(mock.website) || 'no link' }),
  }),
]);
