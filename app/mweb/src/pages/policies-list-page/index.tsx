import { useNavigate } from 'react-router';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import DescriptionIcon from '@mui/icons-material/Description';
import MenuGroup from '../../components/app-header/profile-drawer/MenuGroup';
import MenuRow from '../../components/app-header/profile-drawer/MenuRow';
import { useTranslation } from '../../i18n/useTranslation';
import { useUserInfo } from '../../user-info/useUserInfo';
import PageBackHeader from '../pod-pending-page/PageBackHeader';
import { AIRY } from '../../components/ui-standard/layout';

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
      <Typography role="status" sx={{ fontSize: 15, color: 'text.secondary' }} data-testid="policies-empty">
        {t('studioMenu.policiesEmpty')}
      </Typography>
    );
  } else {
    // The group brings its own page gutter, so it bleeds out of the shell's.
    body = (
      <Box sx={{ mx: -AIRY.gutter }}>
        <MenuGroup testId="policies-list" rise>
          {policies.map((policy) => (
            <MenuRow
              key={policy.id}
              testId={`policy-row-${policy.slug}`}
              icon={<DescriptionIcon />}
              label={policy.title}
              onClick={() => navigate(`/policies/${policy.slug}`)}
            />
          ))}
        </MenuGroup>
      </Box>
    );
  }

  return (
    // Flex gap, not margins: a spaced Stack zeroes its children's margins, the list's bleed among them.
    <Stack spacing={2} useFlexGap sx={{ pb: 2, maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="policies-list-page">
      <PageBackHeader title={t('mweb.common.policies')} backLabel={t('mweb.common.goBack')} />
      {body}
    </Stack>
  );
}
