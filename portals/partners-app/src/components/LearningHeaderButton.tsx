import { Tooltip } from '@mui/material';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import { useNavigate } from 'react-router';
import { DuncitIconButton } from '@duncit/buttons';
import { useFeatureFlag } from '@duncit/app-settings';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { useTranslation } from '../i18n';

/** Where the header's Learning button leads: each studio's how-to videos. */
export const LEARNING_PATH = '/learning';

/**
 * The header's Learning button. It follows Support's Learnings switch, as the
 * apps' Learnings menu does: on unless Support turned it off.
 */
export default function LearningHeaderButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const on = useFeatureFlag(SUPPORT_FLAGS.TUTORIALS, true);
  if (!on) return null;
  const label = t('partners.learning.headerButton');
  return (
    <Tooltip title={label}>
      <DuncitIconButton size="small" onClick={() => navigate(LEARNING_PATH)} aria-label={label} data-testid="learning-header-button">
        <SchoolOutlinedIcon fontSize="small" />
      </DuncitIconButton>
    </Tooltip>
  );
}
