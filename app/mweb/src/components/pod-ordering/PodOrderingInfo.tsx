import { useState } from 'react';
import { useNavigate } from 'react-router';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { podOrderingQuick, type OrderingList } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import PodOrderingSheet from './PodOrderingSheet';

interface Props {
  list: OrderingList;
}

/** The ⓘ beside a list's title: why it starts the way it does. RN twin: PodOrderingInfo. */
export default function PodOrderingInfo({ list }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const quick = podOrderingQuick(t, list);

  const seeAll = () => {
    setOpen(false);
    navigate('/how-pods-are-ordered');
  };

  return (
    <>
      <DuncitIconButton
        data-testid="pod-ordering-info"
        aria-label={quick.title}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        // The 44px target does not make the title row taller.
        sx={{ width: 44, height: 44, my: -1.25, flexShrink: 0, color: 'accent.main' }}
      >
        <InfoOutlinedIcon fontSize="small" />
      </DuncitIconButton>
      <PodOrderingSheet quick={quick} open={open} onClose={() => setOpen(false)} onSeeAll={seeAll} />
    </>
  );
}
