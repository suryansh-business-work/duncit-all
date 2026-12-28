import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { BrandConfirmDialog } from '@/components/brand-list/BrandConfirmDialog';
import { DeletionRequestSheet } from '@/components/brand-list/DeletionRequestSheet';
import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import { DeleteMyBrandDocument, SetMyBrandActiveDocument } from '@/graphql/brand-list';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

interface Props {
  brand: WizardBrand;
  say: (notice: DeskNoticeValue | null) => void;
  onChanged: () => void;
  onDeleted: () => void;
}

interface PartProps {
  title: string;
  body: string;
  label: string;
  danger: boolean;
  testID: string;
  onPress: () => void;
}

function Part({ title, body, label, danger, testID, onPress }: Readonly<PartProps>) {
  return (
    <YStack gap={8} alignItems="flex-start">
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {title}
      </Text>
      <Text fontSize={13} color="$muted">
        {body}
      </Text>
      <DuncitButton
        label={label}
        variant="outline"
        tone={danger ? 'danger' : 'neutral'}
        size="sm"
        testID={testID}
        onPress={onPress}
      />
    </YStack>
  );
}

/**
 * Pause or reactivate an approved brand, or delete the brand: an approved one
 * by request, one still in setup outright. Web twin: BrandDangerZone.
 */
export function BrandDangerZone({ brand, say, onChanged, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'pause' | 'delete' | 'request' | null>(null);
  const [busy, setBusy] = useState(false);
  const approved = brand.status === EcommBrandStatus.Approved;
  const paused = brand.is_active === false;
  const name = brand.brand_name || t('partners.ecommBrandPage.untitledBrand');

  const confirm = async (kind: 'pause' | 'delete') => {
    setBusy(true);
    try {
      if (kind === 'delete') {
        await graphqlRequest(DeleteMyBrandDocument, { id: brand.id }, { auth: true });
        onDeleted();
      } else {
        await graphqlRequest(
          SetMyBrandActiveDocument,
          { id: brand.id, active: paused },
          { auth: true },
        );
        say({ tone: 'success', text: t('partners.ecommBrandPage.visibilityUpdated') });
        onChanged();
      }
      return true;
    } catch (error) {
      say({ tone: 'error', text: toErrorMessage(error, t('mweb.brandOrders.actionFailed')) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard gap={20} testID="brand-danger-zone">
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('partners.brandWizard.danger.title')}
      </Text>
      {approved ? (
        <Part
          title={t('partners.brandWizard.danger.deactivateTitle')}
          body={t('partners.brandWizard.danger.deactivateBody')}
          label={t(
            paused
              ? 'partners.brandWizard.danger.reactivate'
              : 'partners.brandWizard.danger.deactivate',
          )}
          danger={false}
          testID="brand-danger-pause"
          onPress={() => setOpen('pause')}
        />
      ) : null}
      <Part
        title={t('partners.brandWizard.danger.deleteTitle')}
        body={t('partners.brandWizard.danger.deleteBody')}
        label={t('partners.brandWizard.danger.delete')}
        danger
        testID="brand-danger-delete"
        onPress={() => setOpen(approved ? 'request' : 'delete')}
      />
      {open === 'pause' || open === 'delete' ? (
        <BrandConfirmDialog
          pending={{ kind: open, brand }}
          busy={busy ? open : null}
          name={name}
          onConfirm={() => confirm(open)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === 'request' ? (
        <DeletionRequestSheet
          target={{ id: brand.id, name }}
          onClose={() => setOpen(null)}
          onDone={(text) => {
            say({ tone: 'success', text });
            onChanged();
          }}
        />
      ) : null}
    </SurfaceCard>
  );
}
