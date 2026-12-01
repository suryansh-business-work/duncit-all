import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { campaignFactText, type CampaignFact, type CampaignWords } from '@duncit/utils';

import { DetailRow } from '@/screens/lead/tabs/parts/DetailRow';

/** A titled part of one campaign's details. */
export function CampaignSection({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <YStack gap="$1">
      <Text
        role="heading"
        color="$muted"
        fontSize="$1"
        fontWeight="700"
        letterSpacing={0.4}
        textTransform="uppercase"
      >
        {title}
      </Text>
      {children}
    </YStack>
  );
}

/** Facts in order, each a label and its value — the portal's grid as rows. */
export function FactRows({
  facts,
  words,
  testID,
}: Readonly<{ facts: readonly CampaignFact[]; words: CampaignWords; testID: string }>) {
  return (
    <>
      {facts.map((fact) => (
        <DetailRow
          key={fact.id}
          label={words.t(fact.labelKey)}
          value={campaignFactText(fact, words)}
          testID={`${testID}-${fact.id}`}
        />
      ))}
    </>
  );
}
