import { useApolloClient, useMutation } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import CameraAltOutlinedIcon from '@mui/icons-material/CameraAltOutlined';
import CloseIcon from '@mui/icons-material/Close';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { downloadBase64File } from '@duncit/utils';
import type { SimulatorNetworkProfile } from '@duncit/gql-types';
import { NETWORK_KEY, optionsOf } from '../../../shared/labels';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { useCloseSession } from '../../sessions/useCloseSession';
import { SET_SIMULATOR_NETWORK, SIMULATOR_SCREENSHOT, type WorkspaceSession } from '../queries';
import type { Rights } from '../rights';

interface Props {
  session: WorkspaceSession;
  rights: Rights;
  onFullScreen: () => Promise<void>;
  /** Reads the session again: the network it answers with has changed. */
  reload: () => Promise<unknown>;
}

const DATA_URL_HEAD = 'data:image/jpeg;base64,';

/** What is done to the session as a whole: its network, a picture of it, its end. */
export default function SessionActions({ session, rights, onFullScreen, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [setNetwork] = useMutation(SET_SIMULATOR_NETWORK);
  const { busy, run } = useSimulatorAction('SimulatorWorkspace');
  const close = useCloseSession();

  const changeNetwork = (profile: SimulatorNetworkProfile) =>
    run(
      'setNetwork',
      async () => {
        await setNetwork({ variables: { session_id: session.id, profile } });
        await reload();
      },
      t('simulator.workspace.networkChanged'),
    );
  const takePicture = () =>
    run('screenshot', async () => {
      const { data } = await client.query({ query: SIMULATOR_SCREENSHOT, variables: { session_id: session.id }, fetchPolicy: 'network-only' });
      if (data) downloadBase64File(data.simulatorScreenshot.data_url.replace(DATA_URL_HEAD, ''), `${session.application_key}-${session.id}.jpg`, 'image/jpeg');
    });

  return (
    <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={t('simulator.workspace.actions')} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <TextField
        select
        size="small"
        label={t('simulator.session.network')}
        value={session.network_profile}
        disabled={!rights.interact || busy}
        onChange={(event) => changeNetwork(event.target.value as SimulatorNetworkProfile)}
        sx={{ minWidth: 160 }}
      >
        {optionsOf(NETWORK_KEY, t).map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      <DuncitIconButton aria-label={t('simulator.workspace.screenshot')} disabled={!rights.screenshot || busy} onClick={takePicture}>
        <CameraAltOutlinedIcon />
      </DuncitIconButton>
      <DuncitIconButton aria-label={t('simulator.view.fullScreen')} onClick={onFullScreen}>
        <FullscreenIcon />
      </DuncitIconButton>
      {rights.close && (
        <DuncitButton color="error" variant="outlined" startIcon={<CloseIcon />} onClick={() => close(session.id)}>
          {t('simulator.session.close')}
        </DuncitButton>
      )}
    </Stack>
  );
}
