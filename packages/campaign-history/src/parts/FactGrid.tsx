import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { campaignFactText, type CampaignFact, type CampaignWords } from '@duncit/utils';

interface Props {
  facts: readonly CampaignFact[];
  words: CampaignWords;
  /** One that is more than text, before the others. */
  first?: { id: string; label: string; value: ReactNode };
  testId: string;
  /** Each fact's own test id starts with it. */
  factTestId: string;
}

/** Facts side by side, as many to a row as fit: a label over its value. */
export function FactGrid({ facts, words, first, testId, factTestId }: Readonly<Props>) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 1.5 }} data-testid={testId}>
      {first && <InfoRow label={first.label} value={first.value} testId={`${factTestId}-${first.id}`} />}
      {facts.map((fact) => (
        <InfoRow
          key={fact.id}
          label={words.t(fact.labelKey)}
          value={campaignFactText(fact, words)}
          valueSx={{ wordBreak: 'break-word' }}
          testId={`${factTestId}-${fact.id}`}
        />
      ))}
    </Box>
  );
}
