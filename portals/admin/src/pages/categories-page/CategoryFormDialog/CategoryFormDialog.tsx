import {
  Alert,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import IconPickerField from '../../../components/IconPickerField';
import MediaPickerField from '../../../components/MediaPickerField';
import IconLayoutSection from '../IconLayoutSection';
import DarkIconField from './DarkIconField';
import GiftCardArtworkSection from '../GiftCardArtworkSection';
import { useTranslation } from '@duncit/shell';
import { levelLabel, type DialogState } from './constants';
import CoHostSection from './CoHostSection';
import CategoryChallengeTools from '../CategoryChallengeTools';

interface Props {
  dialog: DialogState | null;
  setDialog: (d: DialogState | null) => void;
  busy: boolean;
  opError: string | null;
  onSubmit: () => void;
}

export default function CategoryFormDialog({
  dialog,
  setDialog,
  busy,
  opError,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog open={!!dialog?.open} onClose={() => setDialog(null)} fullWidth maxWidth="sm" data-testid="category-form-dialog">
      <DialogTitle>
        {dialog?.form.id ? 'Edit' : 'New'} {levelLabel(dialog?.level)}
      </DialogTitle>
      <DialogContent>
        {dialog && (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label={t('shell.common.name')}
              value={dialog.form.name}
              onChange={(e) =>
                setDialog({ ...dialog, form: { ...dialog.form, name: e.target.value } })
              }
              fullWidth
              required
              data-testid="category-form-name"
            />
            <ToggleButtonGroup
              value={dialog.form.iconMode}
              exclusive
              fullWidth
              size="small"
              onChange={(_event, nextMode) => {
                if (!nextMode) return;
                setDialog({
                  ...dialog,
                  form: { ...dialog.form, iconMode: nextMode, icon: '' },
                });
              }}
            >
              <ToggleButton value="ICON">{t('admin.categories.muiIcon')}</ToggleButton>
              <ToggleButton value="IMAGE">{t('admin.branding.assetImage')}</ToggleButton>
            </ToggleButtonGroup>
            {dialog.form.iconMode === 'ICON' ? (
              <IconPickerField
                value={dialog.form.icon}
                onChange={(next) =>
                  setDialog({ ...dialog, form: { ...dialog.form, icon: next } })
                }
                helperText={t('admin.categories.muiIconHint')}
              />
            ) : (
              <MediaPickerField
                label={t('admin.categories.imageLight')}
                value={dialog.form.icon}
                onChange={(next) =>
                  setDialog({ ...dialog, form: { ...dialog.form, icon: next } })
                }
                folder="/categories/icons"
                helperText={t('admin.categories.imageLightHint')}
              />
            )}
            <DarkIconField
              value={dialog.form.icon_dark}
              onChange={(next) => setDialog({ ...dialog, form: { ...dialog.form, icon_dark: next } })}
            />
            {/* Icon layout is a CATEGORY-only concept; the server rejects it on
                SUPER/SUB, so the controls are only offered here. */}
            {dialog.level === 'CATEGORY' && (
              <IconLayoutSection
                form={dialog.form}
                onFormChange={(form) => setDialog({ ...dialog, form })}
              />
            )}
            <TextField
              label={t('shell.common.description')}
              value={dialog.form.description}
              onChange={(e) =>
                setDialog({
                  ...dialog,
                  form: { ...dialog.form, description: e.target.value },
                })
              }
              multiline
              minRows={2}
              fullWidth
            />
            {/* Gift card artwork is offered on every level — a card is sold
                for a super category, a category and a sub-category alike. */}
            <GiftCardArtworkSection
              form={dialog.form}
              onFormChange={(form) => setDialog({ ...dialog, form })}
            />
            <TextField
              label={t('admin.categories.media')}
              value={dialog.form.mediaText}
              onChange={(e) =>
                setDialog({
                  ...dialog,
                  form: { ...dialog.form, mediaText: e.target.value },
                })
              }
              multiline
              minRows={3}
              helperText={t('admin.categories.mediaHint')}
              fullWidth
              data-testid="category-form-media"
            />
            <Stack direction="row" spacing={2}>
              <TextField
                label={t('admin.podPlans.sortOrder')}
                type="number"
                value={dialog.form.sort_order}
                onChange={(e) =>
                  setDialog({
                    ...dialog,
                    form: { ...dialog.form, sort_order: Number(e.target.value) || 0 },
                  })
                }
                sx={{ maxWidth: 160 }}
              />
              {dialog.form.id && (
                <TextField
                  label={t('shell.common.status')}
                  select
                  value={dialog.form.is_active ? 'active' : 'inactive'}
                  onChange={(e) =>
                    setDialog({
                      ...dialog,
                      form: { ...dialog.form, is_active: e.target.value === 'active' },
                    })
                  }
                  sx={{ minWidth: 160 }}
                  data-testid="category-form-status"
                >
                  <MenuItem value="active" data-testid="category-form-status-active">{t('admin.profile.active')}</MenuItem>
                  <MenuItem value="inactive" data-testid="category-form-status-inactive">{t('admin.profile.inactive')}</MenuItem>
                </TextField>
              )}
            </Stack>

            {/* Co-hosting is configured per SUB-category — the server rejects
                these fields on SUPER/CATEGORY, so they are only offered here. */}
            {dialog.level === 'SUB' && <CoHostSection dialog={dialog} setDialog={setDialog} />}
            {/* Challenge tools are chosen per SUB-category and nowhere else —
                nothing is inherited from the levels above. */}
            {dialog.level === 'SUB' && <CategoryChallengeTools categoryId={dialog.form.id} />}
            {opError && <Alert severity="error" data-testid="category-form-error">{opError}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={() => setDialog(null)}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton
          variant="contained"
          onClick={onSubmit}
          disabled={busy || !dialog?.form.name?.trim()}
          data-testid="category-form-save"
        >
          {busy ? 'Saving…' : 'Save'}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
