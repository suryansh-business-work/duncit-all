import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import PanToolOutlinedIcon from '@mui/icons-material/PanToolOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { GIVE_BACK_SIMULATOR, TAKE_OVER_SIMULATOR, type WorkspaceSession } from '../queries';
import type { Rights } from '../rights';

interface Props {
  session: WorkspaceSession;
  rights: Rights;
}

/** Whose hands are on the session, and the way to change that. */
export default function ControlCard({ session, rights }: Readonly<Props>) {
  const { t } = useTranslation();
  const [takeOver] = useMutation(TAKE_OVER_SIMULATOR);
  const [giveBack] = useMutation(GIVE_BACK_SIMULATOR);
  const { busy, run } = useSimulatorAction('SimulatorControl');
  const variables = { session_id: session.id };
  return (
    <SectionCard title={t('simulator.control.title')}>
      <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Typography variant="body2" role="status" data-testid="simulator-control">
          {session.control === 'AI' ? t('simulator.control.ai') : t('simulator.control.human')}
        </Typography>
        {rights.takeOver && (
          <DuncitButton
            variant="contained"
            startIcon={<PanToolOutlinedIcon />}
            loading={busy}
            onClick={() => run('takeOver', () => takeOver({ variables }), t('simulator.control.taken'))}
          >
            {t('simulator.control.takeOver')}
          </DuncitButton>
        )}
        {rights.giveBack && (
          <DuncitButton
            variant="outlined"
            startIcon={<SmartToyOutlinedIcon />}
            loading={busy}
            onClick={() => run('giveBack', () => giveBack({ variables }), t('simulator.control.given'))}
          >
            {t('simulator.control.giveBack')}
          </DuncitButton>
        )}
      </Stack>
    </SectionCard>
  );
}
