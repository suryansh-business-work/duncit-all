import { DuncitButton } from '@duncit/buttons';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PinnedBottomBar from '../../components/PinnedBottomBar';

interface Props {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  testId: string;
}

/** A desk's "add one" button, pinned above the bottom menu. The page keeps
 * PINNED_BAR_ROOM under its list. Native twin: brand-studio/DeskPrimaryAction. */
export default function DeskPrimaryAction({ label, onClick, disabled = false, testId }: Readonly<Props>) {
  return (
    <PinnedBottomBar testId={`${testId}-bar`}>
      <DuncitButton variant="contained" size="large" fullWidth startIcon={<AddRoundedIcon />} disabled={disabled} onClick={onClick} data-testid={testId}>
        {label}
      </DuncitButton>
    </PinnedBottomBar>
  );
}
