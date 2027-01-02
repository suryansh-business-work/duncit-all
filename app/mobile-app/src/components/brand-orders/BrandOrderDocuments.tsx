import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { SHIPMENT_DOCUMENTS, type ShipmentDocumentKind } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  busy: boolean;
  onDocument: (kind: ShipmentDocumentKind, mode: 'print' | 'download') => void;
}

const NAME_KEYS: Readonly<Record<ShipmentDocumentKind, string>> = {
  LABEL: 'mweb.brandOrders.documentLabel',
  INVOICE: 'mweb.brandOrders.documentInvoice',
  MANIFEST: 'mweb.brandOrders.documentManifest',
};

interface IconActionProps {
  label: string;
  icon: 'print' | 'file-download';
  disabled: boolean;
  testID: string;
  onPress: () => void;
}

function IconAction({ label, icon, disabled, testID, onPress }: Readonly<IconActionProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      tabIndex={0}
      width={44}
      height={44}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      opacity={disabled ? 0.5 : 1}
      pressStyle={PRESS_STYLE.control}
      onPress={disabled ? undefined : onPress}
    >
      <MaterialIcons name={icon} size={20} color={color} />
    </XStack>
  );
}

/** The shipping label, GST invoice and pickup manifest — one row opens them,
 * each to print or to save. RN twin of mWeb's BrandOrderDocuments. */
export function BrandOrderDocuments({ busy, onDocument }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary, muted } = useThemeColors();
  const [open, setOpen] = useState(false);
  // The sheet closes first, so the print dialog and the outcome are not under it.
  const pick = (kind: ShipmentDocumentKind, mode: 'print' | 'download') => {
    setOpen(false);
    onDocument(kind, mode);
  };

  return (
    <>
      <XStack
        testID="brand-order-documents"
        role="button"
        aria-label={`${t('mweb.brandOrders.documents')}, ${t('mweb.brandOrders.documentsHint')}`}
        tabIndex={0}
        alignItems="center"
        gap={12}
        minHeight={52}
        borderTopWidth={1}
        borderColor="$borderColor"
        pressStyle={PRESS_STYLE.row}
        onPress={() => setOpen(true)}
      >
        <MaterialIcons name="description" size={22} color={primary} />
        <YStack flex={1}>
          <Text fontSize={14} fontWeight="700" color="$color">
            {t('mweb.brandOrders.documents')}
          </Text>
          <Text fontSize={12} color="$muted">
            {t('mweb.brandOrders.documentsHint')}
          </Text>
        </YStack>
        <MaterialIcons name="chevron-right" size={22} color={muted} />
      </XStack>
      <DuncitDialog
        open={open}
        onClose={() => setOpen(false)}
        testID="brand-order-documents-sheet"
        title={t('mweb.brandOrders.documents')}
        closeLabel={t('mweb.common.close')}
      >
        <YStack>
          {SHIPMENT_DOCUMENTS.map((doc, index) => (
            <XStack
              key={doc.kind}
              alignItems="center"
              gap={12}
              minHeight={56}
              borderTopWidth={index === 0 ? 0 : 1}
              borderColor="$borderColor"
            >
              <MaterialIcons name="description" size={22} color={primary} />
              <Text flex={1} fontSize={15} fontWeight="700" color="$color">
                {t(NAME_KEYS[doc.kind])}
              </Text>
              <IconAction
                label={t(doc.printKey)}
                icon="print"
                disabled={busy}
                testID={`brand-order-print-${doc.kind}`}
                onPress={() => pick(doc.kind, 'print')}
              />
              <IconAction
                label={t(doc.downloadKey)}
                icon="file-download"
                disabled={busy}
                testID={`brand-order-download-${doc.kind}`}
                onPress={() => pick(doc.kind, 'download')}
              />
            </XStack>
          ))}
        </YStack>
      </DuncitDialog>
    </>
  );
}
