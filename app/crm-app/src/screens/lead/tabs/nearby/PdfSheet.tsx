import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { NEARBY_TYPE_KEY, nearbyPdfPlaceText } from '@duncit/utils';

import { CheckRow } from '@/components/CheckRow';
import { DuncitButton } from '@/components/DuncitButton';
import type { NearbyPdf } from '@/features/nearby/nearbyTypes';
import { useNearbyPdf } from '@/features/nearby/useNearbyPdf';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '../TabAlert';
import { TabSheet } from '../TabSheet';

interface FoundProps {
  pdf: NearbyPdf;
  onShortlist: (ids: string[]) => void;
}

/** Who in the file Duncit has, with how far they are, and what it does not know. */
function Found({ pdf, onShortlist }: Readonly<FoundProps>) {
  const { t } = useTranslation();
  const [ticked, setTicked] = useState<string[]>([]);
  return (
    <YStack gap="$2" testID="nearby-pdf-found">
      <Text fontWeight="700" role="heading">
        {pdf.rows.length > 0
          ? t('strategic.nearby.pdf.foundTitle')
          : t('strategic.nearby.pdf.noneFound')}
      </Text>
      {pdf.rows.map((row) => {
        const { id, name, entity_type } = row.record;
        return (
          <CheckRow
            key={id}
            label={`${name} (${t(NEARBY_TYPE_KEY[entity_type])}): ${nearbyPdfPlaceText(t, row)}`}
            checked={ticked.includes(id)}
            onChange={(checked) =>
              setTicked(checked ? [...ticked, id] : ticked.filter((other) => other !== id))
            }
            testID={`nearby-pdf-${id}`}
          />
        );
      })}
      {pdf.unmatched_total > 0 ? (
        <>
          <Text fontWeight="700" role="heading">
            {t('strategic.nearby.pdf.unknownTitle', { vars: { count: pdf.unmatched_total } })}
          </Text>
          <Text color="$muted">{pdf.unmatched.join(', ')}</Text>
        </>
      ) : null}
      {ticked.length > 0 ? (
        <DuncitButton
          label={t('strategic.shortlist.save', { count: ticked.length })}
          fullWidth
          onPress={() => onShortlist(ticked)}
          testID="nearby-pdf-shortlist"
        />
      ) : null}
    </YStack>
  );
}

interface Props {
  anchorId: string;
  onClose: () => void;
  onShortlist: (ids: string[]) => void;
}

/** Reads a PDF for people Duncit already has. Nothing is saved from it unless they are put on a shortlist. */
export function PdfSheet({ anchorId, onClose, onShortlist }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, problem, pdf, reads, choose } = useNearbyPdf(anchorId);
  return (
    <TabSheet
      open
      title={t('strategic.nearby.pdf.title')}
      busy={busy}
      onClose={onClose}
      testID="nearby-pdf"
    >
      <Text color="$muted">{t('strategic.nearby.pdf.hint')}</Text>
      <DuncitButton
        label={pdf ? t('strategic.nearby.pdf.another') : t('strategic.nearby.pdf.choose')}
        variant={pdf ? 'outline' : 'solid'}
        fullWidth
        loading={busy}
        onPress={choose}
        testID="nearby-pdf-choose"
      />
      {problem ? (
        <TabAlert tone="danger" testID="nearby-pdf-problem">
          {problem}
        </TabAlert>
      ) : null}
      {pdf ? <Found key={reads} pdf={pdf} onShortlist={onShortlist} /> : null}
    </TabSheet>
  );
}
