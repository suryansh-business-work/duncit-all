import type { ReactNode } from 'react';
import SquareTile from '../../components/ui-standard/SquareTile';

type IconPosition = 'TOP' | 'BOTTOM' | 'LEFT' | 'RIGHT';

/** A category's admin icon layout (Category catalogue). Still carried on the
 * category data; the tiles draw every icon at the same size. */
export interface IconLayout {
  position: IconPosition;
  width: number;
  height: number;
}

interface VibeTabProps {
  testId: string;
  label: string;
  icon: ReactNode;
  selected: boolean;
  onClick: () => void;
}

/** A top-level category as the design standard's square tile: its line icon
 * over its name; selected = the accent fill. Native twin: VibeCategoryTab. */
export default function VibeTab({ testId, label, icon, selected, onClick }: Readonly<VibeTabProps>) {
  return <SquareTile testId={testId} label={label} icon={icon} selected={selected} onClick={onClick} />;
}
