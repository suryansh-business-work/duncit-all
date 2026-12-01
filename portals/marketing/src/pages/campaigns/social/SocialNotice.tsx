import { Alert } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import type { NoticeProps } from '../registry';
import FixList from './notice/FixList';
import { useNetwork } from './notice/useNetwork';

/** What has to be put right on a network, above everything else about it. Nothing when all is well. */
export default function SocialNotice({ channel }: Readonly<NoticeProps>) {
  const { network, error } = useNetwork(channel);
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  return network ? <FixList network={network} fixes={network.missing} /> : null;
}
