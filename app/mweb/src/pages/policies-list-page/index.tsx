import { useNavigate } from 'react-router';
import { CircularProgress, Stack, Typography } from '@mui/material';
import GavelIcon from '@mui/icons-material/Gavel';
import MenuGroup from '../../components/app-header/profile-drawer/MenuGroup';
import MenuRow from '../../components/app-header/profile-drawer/MenuRow';
import { useTranslation } from '../../i18n/useTranslation';
import { useUserInfo } from '../../user-info/useUserInfo';
import PageBackHeader from '../pod-pending-page/PageBackHeader';

/**
 * Policies (/policies) — every public policy as a list, each opening its page.
 * The Studio's Help › Policies row opens it, as the Partner app's Help group
 * does; native has the same Policies screen. The menu still lists them inline.
 */
export default function PoliciesListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { policies, loading } = useUserInfo();

  let body;
  if (loading) {
    body = (
      <Stack sx={{ alignItems: 'center', py: 4 }} data-testid="policies-loading">
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={22} />
      </Stack>
    );
  } else if (policies.length === 0) {
    body = (
      <Typography role="status" sx={{ px: 2, fontSize: 15, color: 'text.secondary' }} data-testid="policies-empty">
        {t('studioMenu.policiesEmpty')}
      </Typography>
    );
  } else {
    body = (
      <MenuGroup testId="policies-list">
        {policies.map((policy) => (
          <MenuRow
            key={policy.id}
            testId={`policy-row-${policy.slug}`}
            icon={<GavelIcon />}
            label={policy.title}
            onClick={() => navigate(`/policies/${policy.slug}`)}
          />
        ))}
      </MenuGroup>
    );
  }

  return (
    <Stack spacing={2} sx={{ py: 2, maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="policies-list-page">
      <Stack sx={{ px: 2 }}>
        <PageBackHeader title={t('mweb.common.policies')} backLabel={t('mweb.common.goBack')} />
      </Stack>
      {body}
    </Stack>
  );
}
