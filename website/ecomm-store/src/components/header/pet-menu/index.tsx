import { useId } from 'react';
import { ClickAwayListener, Stack } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import { DuncitButton } from '@duncit/buttons';

import type { StoreNavigation } from '../../../graphql/settings';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { PetPanel } from './PetPanel';
import { useHoverMenu } from './useHoverMenu';

/** One button per pet at the start of the nav row, each opening that pet's whole menu under the header. */
export function PetMenus({ nav }: Readonly<{ nav: StoreNavigation }>) {
  const panelId = useId();
  const { open, close, trigger, region } = useHoverMenu();
  const pet = nav.pet_types.find((p) => p.id === open);
  return (
    <ClickAwayListener onClickAway={close}>
      <Stack direction="row" {...region} sx={{ alignSelf: 'stretch', alignItems: 'center', gap: '28px', flexShrink: 0 }}>
        {nav.pet_types.map((p) => (
          <DuncitButton
            key={p.id}
            {...trigger(p.id)}
            aria-controls={open === p.id ? panelId : undefined}
            endIcon={<KeyboardArrowDownRoundedIcon sx={{ transition: 'transform 160ms', transform: open === p.id ? 'rotate(180deg)' : 'none' }} />}
            sx={{ height: '100%', px: 0, minWidth: 0, borderRadius: 0, color: T.ink, fontWeight: 600, '&:hover': { bgcolor: 'transparent' } }}
            data-testid={`pet-menu-${p.slug}`}
          >
            {p.name}
          </DuncitButton>
        ))}
        {pet ? <PetPanel key={pet.id} id={panelId} nav={nav} pet={pet} onNavigate={close} /> : null}
      </Stack>
    </ClickAwayListener>
  );
}
