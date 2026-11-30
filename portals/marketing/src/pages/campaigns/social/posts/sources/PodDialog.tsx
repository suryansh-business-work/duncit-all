import { useState } from 'react';
import { useTranslation } from '@duncit/app-settings';
import PodPicker from '../../../../pod-promos-page/preview/PodPicker';
import type { PodPromoCandidate } from '../../../../pod-promos-page/queries';
import { SOCIAL_POD_POST, type PodSource } from '../../queries';
import { postFromPod } from '../post-sources';
import SourceDialog, { type SourceProps } from './SourceDialog';
import { useMakePost } from './useMakePost';

/** The pods that are coming up. Its banners and its caption are made when one is picked; nothing is promoted by it. */
export default function PodDialog({ channel, onClose, onPick }: Readonly<SourceProps>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const { make, busy, error } = useMakePost(onPick);

  const use = ({ id }: PodPromoCandidate) => {
    setPicked(id);
    return make(async (client) => {
      const answer = await client.mutate<{ previewPodPromo: PodSource }>({ mutation: SOCIAL_POD_POST, variables: { pod_id: id } });
      const pod = answer.data?.previewPodPromo;
      return pod ? postFromPod(channel, pod) : null;
    });
  };

  return (
    <SourceDialog title={t('marketing.campaigns.social.source.pickPod')} text={t('marketing.campaigns.social.source.podText')} busy={busy} error={error} onClose={onClose}>
      <PodPicker selectedId={picked} onPick={use} />
    </SourceDialog>
  );
}
