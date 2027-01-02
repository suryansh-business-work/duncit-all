import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Chip, Drawer, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import {
  BLANK_VENUE_SPACE,
  spacesTotal,
  takenSpaceNames,
  withSpace,
  withoutSpace,
  type VenueSpaceLimits,
  type VenueSpaceValues,
} from '@duncit/forms/schemas';
import type { UploadSurface } from '@duncit/media-picker';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { SpaceForm } from './space-form';
import SpaceRow from './SpaceRow';
import { useSaveState } from './useSaveState';

export interface VenueSpacesEditorProps {
  spaces: readonly VenueSpaceValues[];
  limits: VenueSpaceLimits;
  /** The whole list after one change. A setup page saves it there and then; a console form keeps it until its own Save. */
  onChange: (next: VenueSpaceValues[]) => Promise<void> | void;
  surface?: UploadSurface;
  /** Staff may leave a venue without spaces; an owner's venue keeps at least one. */
  mayBeEmpty?: boolean;
  /** The page's own main action, set beside "Add space" on the pinned bar. */
  barAction?: ReactNode;
}

type Open = { index: number | null; space: VenueSpaceValues };

/** The spaces as one list card, a hairline between rows. */
const LIST_SX = { listStyle: 'none', p: 0, m: 0, border: 1, borderColor: 'divider', borderRadius: `${radii.md}px`, bgcolor: 'background.paper', '& > li + li': { borderTop: 1, borderColor: 'divider' } } as const;

/** "Your spaces": every table, hall or area of a venue, each added and edited in its own drawer. */
export default function VenueSpacesEditor({ spaces, limits, onChange, surface = 'PORTALS', mayBeEmpty = false, barAction }: Readonly<VenueSpacesEditorProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open | null>(null);
  const [removing, setRemoving] = useState<{ index: number; name: string } | null>(null);
  const { saving, error, run, clear } = useSaveState();
  const editing = open?.index ?? null;
  const taken = useMemo(() => takenSpaceNames(spaces, editing), [spaces, editing]);
  const total = spacesTotal(spaces);
  const full = spaces.length >= limits.capacity_item_limit;

  const show = (next: Open) => {
    clear();
    setOpen(next);
  };
  const save = (next: VenueSpaceValues[], done?: () => void) =>
    run(async () => {
      await onChange(next);
      done?.();
    });
  const remove = (index: number) => {
    setRemoving(null);
    return save(withoutSpace(spaces, index));
  };

  const addButton = (
    <DuncitButton
      variant="outlined"
      startIcon={<AddIcon />}
      disabled={full || saving}
      onClick={() => show({ index: null, space: BLANK_VENUE_SPACE })}
      sx={{ alignSelf: 'flex-start' }}
      data-testid="space-add"
    >
      {t('partners.venueSpaces.add')}
    </DuncitButton>
  );

  return (
    <Stack spacing={1.5} data-testid="venue-spaces">
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Stack>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('partners.venueSpaces.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('partners.venueSpaces.hint')}
          </Typography>
        </Stack>
        {total > 0 && (
          <Chip size="small" color="primary" variant="outlined" sx={{ fontWeight: 700, flexShrink: 0 }} data-testid="venue-spaces-total" label={t('partners.venueSpaces.total', { vars: { total } })} />
        )}
      </Stack>
      {error && !open && <Alert severity="error">{error}</Alert>}
      {spaces.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('partners.venueSpaces.empty')}
        </Typography>
      ) : (
        <Stack component="ul" sx={LIST_SX}>
          {spaces.map((space, index) => (
            <SpaceRow
              key={`${space.label}-${index}`}
              space={space}
              index={index}
              busy={saving}
              onEdit={() => show({ index, space })}
              onRemove={mayBeEmpty || spaces.length > 1 ? () => setRemoving({ index, name: space.label }) : undefined}
              onAi={(ai_enabled) => save(withSpace(spaces, index, { ...space, ai_enabled }))}
            />
          ))}
        </Stack>
      )}
      <PinnedAction testId="space-add-bar">
        {barAction ? (
          <Stack direction="row" spacing={1}>
            {addButton}
            {barAction}
          </Stack>
        ) : (
          addButton
        )}
      </PinnedAction>
      {full && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {t('partners.venueSpaces.limit', { vars: { max: limits.capacity_item_limit } })}
        </Typography>
      )}
      <Drawer
        anchor="right"
        open={open !== null}
        onClose={() => setOpen(null)}
        slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'space-drawer-title', sx: { width: { xs: '100%', sm: 420 } } } }}
      >
        {open && (
          <Stack spacing={2.5} sx={{ p: 2.5 }}>
            <Typography id="space-drawer-title" variant="h6" component="h2">
              {open.index === null ? t('partners.venueSpaces.addTitle') : t('partners.venueSpaces.editTitle', { vars: { name: open.space.label } })}
            </Typography>
            <SpaceForm
              initialValues={open.space}
              limits={limits}
              taken={taken}
              surface={surface}
              saving={saving}
              error={error}
              onSubmit={(space) => save(withSpace(spaces, open.index, space), () => setOpen(null))}
              onCancel={() => setOpen(null)}
            />
          </Stack>
        )}
      </Drawer>
      {removing && (
        <ConfirmDialog
          open
          destructive
          title={t('partners.venueSpaces.removeTitle', { vars: { name: removing.name } })}
          message={t('partners.venueSpaces.removeBody')}
          confirmLabel={t('partners.venueSpaces.removeConfirm')}
          onConfirm={() => remove(removing.index)}
          onClose={() => setRemoving(null)}
        />
      )}
    </Stack>
  );
}
