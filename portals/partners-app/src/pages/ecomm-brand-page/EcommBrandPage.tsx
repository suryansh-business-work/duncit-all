import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifyError, notifySuccess } from '@duncit/dialogs';
import { useApolloTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import { BrandPauseDialog } from '@duncit/brand-studio';
import PartnerBrandsTable from './PartnerBrandsTable';
import { DELETE_MY_BRAND, MY_BRANDS_TABLE, type EcommBrandRow } from '@duncit/brand-studio';
import {
  DeletionRequestDialog,
  WithdrawDeletionDialog,
  useDeletionRequests,
  type DeletionRequestRow,
  type DeletionTarget,
  type WithdrawTarget,
} from '@duncit/brand-studio';
import { primaryHeroBackground } from '../../components/primaryHero';

const detailsPath = (brand: EcommBrandRow) => `/ecomm-brand/${brand.id}`;
const editPath = (brand: EcommBrandRow) => `/ecomm-brand/${brand.id}/edit`;

/** "Your brands": the table, and the doors into the wizard, products and settings. */
export default function EcommBrandPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [deleteBrand, deleteState] = useMutation<any>(DELETE_MY_BRAND);
  const [pauseTarget, setPauseTarget] = useState<EcommBrandRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EcommBrandRow | null>(null);
  const [requestTarget, setRequestTarget] = useState<DeletionTarget | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<WithdrawTarget | null>(null);
  const { openFor, reload } = useDeletionRequests();
  const deletionFor = useCallback((brand: EcommBrandRow) => openFor('BRAND', brand.id), [openFor]);
  const nameOf = (brand: EcommBrandRow) => brand.brand_name || t('partners.ecommBrandPage.untitledBrand');

  const fetchRows = useApolloTableFetch<EcommBrandRow>(client, MY_BRANDS_TABLE, 'myEcommBrandsTable');

  // A LIVE brand is a deletion request the Products team reviews; one still in setup is deleted outright.
  const startDelete = (brand: EcommBrandRow) => {
    if (brand.status === 'APPROVED') setRequestTarget({ kind: 'BRAND', id: brand.id, name: nameOf(brand) });
    else setDeleteTarget(brand);
  };
  const deletionChanged = () => {
    reload();
    refetchRef.current?.();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBrand({ variables: { brand_doc_id: deleteTarget.id } });
      notifySuccess(t('partners.brandWizard.danger.deleted'));
      setDeleteTarget(null);
      refetchRef.current?.();
    } catch (error) {
      notifyError(parseApiError(error));
      setDeleteTarget(null);
    }
  };

  return (
    <Stack spacing={2.25} sx={{ width: '100%' }} data-testid="ecomm-brand-page">
      <Box sx={{ p: 2.5, borderRadius: 2, color: 'common.white', background: primaryHeroBackground }}>
        <Typography variant="overline" sx={{ fontWeight: 800 }}>
          {t('partners.common.partnerTools')}
        </Typography>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 900, lineHeight: 1.05 }}>
          {t('partners.ecommBrandPage.heroTitle')}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
          {t('partners.ecommBrandPage.heroIntro')}
        </Typography>
      </Box>

      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <CardContent>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 900, mb: 2 }}>
            {t('partners.ecommBrandPage.yourBrands')}
          </Typography>
          <PartnerBrandsTable
            fetchRows={fetchRows}
            refetchRef={refetchRef}
            toolbarActions={
              <DuncitButton
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => navigate('/ecomm-brand/new')}
                data-testid="brands-new-brand"
              >
                {t('partners.ecommBrandPage.newBrand')}
              </DuncitButton>
            }
            onView={(brand) => navigate(detailsPath(brand))}
            onOpen={(brand) => navigate(editPath(brand))}
            onIntegrations={(brand) => navigate(`${editPath(brand)}?step=integration`)}
            onManageProducts={(brand) => navigate(`/ecomm-brand/${brand.id}/products`)}
            onSettings={(brand) => navigate(`/ecomm-brand/${brand.id}/settings`)}
            onToggleActive={setPauseTarget}
            onDelete={startDelete}
            deletionFor={deletionFor}
            onWithdrawDeletion={(brand: EcommBrandRow, request: DeletionRequestRow) => setWithdrawTarget({ request, name: nameOf(brand) })}
          />
        </CardContent>
      </Card>

      <BrandPauseDialog
        target={pauseTarget}
        onClose={() => setPauseTarget(null)}
        onDone={(text) => {
          notifySuccess(text);
          refetchRef.current?.();
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('partners.brandWizard.danger.deleteConfirmTitle', {
          vars: { brand: deleteTarget?.brand_name || t('partners.ecommBrandPage.untitledBrand') },
        })}
        message={t('partners.brandWizard.danger.deleteConfirmBody')}
        destructive
        busy={deleteState.loading}
        busyLabel={t('shell.common.deleting')}
        confirmLabel={t('shell.common.delete')}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
      <DeletionRequestDialog target={requestTarget} onClose={() => setRequestTarget(null)} onDone={deletionChanged} />
      <WithdrawDeletionDialog target={withdrawTarget} onClose={() => setWithdrawTarget(null)} onDone={deletionChanged} />
    </Stack>
  );
}
