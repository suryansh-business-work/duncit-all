import { Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import type { PodChangeRow } from '@duncit/utils';
import { useTranslation } from './i18n';

interface FactItem {
  label: string;
  value: string;
}

/** One `Label  Value` fact. Hoisted so it is never redefined per render. */
function Fact({ label, value }: Readonly<FactItem>) {
  return (
    <Stack sx={{ minWidth: 120 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Stack>
  );
}

interface Props {
  testId: string;
  row: PodChangeRow;
  /** The offered slot, already formatted; empty when there is none. */
  slotWhen: string;
  /** Already formatted filing date. */
  filedOn: string;
  /** The mWeb look: a label and its value on one line, as on native. */
  member: boolean;
  /** The requester's own list, which also says who holds the offer. */
  mine: boolean;
}

/** What a change request says about itself, in either look. */
export default function ChangeRequestFacts({ testId, row, slotWhen, filedOn, member, mine }: Readonly<Props>) {
  const { t } = useTranslation();
  const reason = row.reason || t('changeRequest.noReason');
  const facts: FactItem[] = [
    { label: t('changeRequest.requestNo'), value: row.change_request_no },
    { label: t('changeRequest.filedOn'), value: filedOn },
    { label: t('changeRequest.attendees'), value: String(row.pod.attendee_count) },
  ];
  if (row.health_penalty > 0) {
    facts.push({ label: t('changeRequest.pointsDeducted'), value: `-${row.health_penalty}` });
  }
  if (member && mine) {
    facts.push({ label: t('changeRequest.offeredTo'), value: row.offer?.display_name || t('changeRequest.nobodyYet') });
  }
  if (slotWhen) facts.push({ label: t('changeRequest.slot'), value: slotWhen });

  if (member) {
    return (
      <Stack spacing={1}>
        {facts.map((fact) => (
          <InfoRow key={fact.label} variant="split" label={fact.label} value={fact.value} />
        ))}
        <InfoRow variant="split" label={t('changeRequest.reason')} value={<span data-testid={`${testId}-reason`}>{reason}</span>} />
      </Stack>
    );
  }

  return (
    <>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
        {facts.map((fact) => (
          <Fact key={fact.label} label={fact.label} value={fact.value} />
        ))}
      </Stack>
      <Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
          {t('changeRequest.reason')}
        </Typography>
        <Typography data-testid={`${testId}-reason`} variant="body2">
          {reason}
        </Typography>
      </Stack>
    </>
  );
}
