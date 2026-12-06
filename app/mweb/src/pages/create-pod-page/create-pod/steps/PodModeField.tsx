import type { ReactNode } from 'react';
import { Controller } from 'react-hook-form';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { layout } from '@duncit/auth-tokens';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { useTranslation } from '../../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../../theme';
import { UI } from '../../../../components/ui-standard/layout';
import { popIn } from '../motion';
import type { CreatePodForm } from '../create-pod.types';

/** A screen narrower than the shared compact width: the cards stack (native twin's rule). */
const COMPACT = `@media (max-width: ${layout.compactWidth - 0.02}px)`;

interface ModeCardProps {
  value: 'PHYSICAL' | 'VIRTUAL';
  icon: ReactNode;
  title: string;
  hint: string;
  selected: boolean;
  onPick: () => void;
}

/** One way to meet, as a card: its icon, its name and a line saying what it
 * means. Picked = an accent outline on a soft accent wash, with a check. */
function ModeCard({ value, icon, title, hint, selected, onPick }: Readonly<ModeCardProps>) {
  return (
    <ButtonBase
      data-testid={`create-pod-mode-${value}`}
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      sx={(theme) => ({
        flex: 1,
        minWidth: 0,
        minHeight: 104,
        p: 1.5,
        borderRadius: UI.tileRadius,
        border: '2px solid',
        borderColor: selected ? 'primary.main' : 'var(--duncit-card-border)',
        bgcolor: selected ? 'action.selected' : 'background.paper',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        gap: 1,
        textAlign: 'left',
        position: 'relative',
        transition: theme.transitions.create(['border-color', 'background-color', 'transform'], { duration: theme.transitions.duration.short }),
        '&:active': { transform: 'scale(0.98)' },
        '&.Mui-focusVisible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        // Stacked, each card is a full-width row; the right inset keeps the text clear of the check.
        [COMPACT]: { flex: 'none', minHeight: 0, flexDirection: 'row', alignItems: 'center', pr: 5 },
      })}
    >
      <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: selected ? 'primary.main' : 'action.hover', color: selected ? 'primary.contrastText' : 'text.primary' }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.25 }}>{title}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.3 }}>{hint}</Typography>
      </Box>
      {selected && (
        <CheckCircleRoundedIcon
          aria-hidden
          sx={(theme) => ({ position: 'absolute', top: 10, right: 10, fontSize: 22, color: 'primary.main', animation: `${popIn} ${theme.transitions.duration.complex}ms ease-out` })}
        />
      )}
    </ButtonBase>
  );
}

/** Physical or virtual — decides whether Where & when asks for a venue or a
 * meeting. Two cards side by side (one under the other on a narrow screen),
 * each saying what it means, so the choice reads without knowing the words.
 * Native twin: PodModeField. */
export default function PodModeField({ form }: Readonly<{ form: CreatePodForm }>) {
  const { control, setValue } = form;
  const { t } = useTranslation();
  return (
    <Box sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography id="create-pod-mode-label" variant="subtitle2" component="h3" sx={{ mb: 1.25 }}>
        {t('mweb.createPod.podMode')}
      </Typography>
      <Controller
        control={control}
        name="pod_mode"
        render={({ field }) => {
          const pick = (next: 'PHYSICAL' | 'VIRTUAL') => {
            if (next === field.value) return;
            field.onChange(next);
            // The club list depends on the mode, so the old pick may not be in it.
            // The Free/Paid pick survives the switch: a physical pod may be free too.
            setValue('club_id', '', { shouldDirty: true });
          };
          return (
            <Stack data-testid="create-pod-mode" role="radiogroup" aria-labelledby="create-pod-mode-label" direction="row" spacing={1.25} useFlexGap sx={{ [COMPACT]: { flexDirection: 'column' } }}>
              <ModeCard
                value="PHYSICAL"
                icon={<StorefrontRoundedIcon />}
                title={t('mweb.createPod.modePhysical')}
                hint={t('mweb.createPod.modePhysicalHint')}
                selected={field.value === 'PHYSICAL'}
                onPick={() => pick('PHYSICAL')}
              />
              <ModeCard
                value="VIRTUAL"
                icon={<VideocamRoundedIcon />}
                title={t('mweb.createPod.modeVirtual')}
                hint={t('mweb.createPod.modeVirtualHint')}
                selected={field.value === 'VIRTUAL'}
                onPick={() => pick('VIRTUAL')}
              />
            </Stack>
          );
        }}
      />
    </Box>
  );
}
