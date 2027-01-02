import {
  Alert,
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useQuery } from '@apollo/client/react';
import { QUERY, type FeatureFlagRow, type FlagEdit } from './queries';
import { groupOptions } from './flag-groups';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  open: boolean;
  editing: FlagEdit;
  setEditing: (next: FlagEdit | ((prev: FlagEdit) => FlagEdit)) => void;
  busy: boolean;
  opError: string | null;
  onClose: () => void;
  onSave: () => void;
}

export default function FlagEditDialog({
  open,
  editing,
  setEditing,
  busy,
  opError,
  onClose,
  onSave,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ featureFlags: FeatureFlagRow[] }>(QUERY, { skip: !open });
  const rows = data?.featureFlags ?? [];
  // A flag with flags inside it is a group, and groups are one level deep.
  const isGroup = !!editing.id && rows.some((row) => row.parent_key === editing.key);
  const groupLocked = !!editing.is_system || isGroup;
  let groupHelp = t('tech.featureFlags.groupHint');
  if (editing.is_system) groupHelp = t('tech.featureFlags.groupFixed');
  else if (isGroup) groupHelp = t('tech.featureFlags.isGroupHint');
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editing.id ? 'Edit Flag' : 'New Feature Flag'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            label={t('tech.featureFlags.key')}
            required={!editing.id}
            value={editing.key}
            onChange={(e) => setEditing((p) => ({ ...p, key: e.target.value }))}
            disabled={!!editing.id}
            helperText={t('tech.featureFlags.lowercaseEGVenueBooking')}
            fullWidth
          />
          <TextField
            label={t('shell.common.name')}
            required
            value={editing.name}
            onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
            helperText={t('tech.featureFlags.nameHint')}
            fullWidth
          />
          <TextField
            label={t('shell.common.description')}
            value={editing.description}
            onChange={(e) => setEditing((p) => ({ ...p, description: e.target.value }))}
            helperText={t('tech.featureFlags.descriptionHint')}
            fullWidth
            multiline
            minRows={2}
          />
          <TextField
            select
            label={t('tech.featureFlags.group')}
            value={editing.parent_key}
            onChange={(e) => setEditing((p) => ({ ...p, parent_key: e.target.value }))}
            disabled={groupLocked}
            helperText={groupHelp}
            fullWidth
            slotProps={{ htmlInput: { 'data-testid': 'flag-edit-group' } }}
          >
            <MenuItem value="">{t('tech.featureFlags.noGroup')}</MenuItem>
            {groupOptions(rows, editing.key).map((row) => (
              <MenuItem key={row.key} value={row.key}>
                {row.name} ({row.key})
              </MenuItem>
            ))}
          </TextField>
          <Box>
            <Stack direction="row" spacing={1} sx={{
              alignItems: "center"
            }}>
              <Switch
                slotProps={{ input: { 'aria-label': t('tech.featureFlags.enabled'), 'aria-describedby': 'flag-edit-enabled-hint', 'data-testid': 'flag-edit-enabled' } as Record<string, string> }}
                checked={editing.enabled}
                onChange={(_, v) => setEditing((p) => ({ ...p, enabled: v }))}
              />
              <Typography variant="body2">{editing.enabled ? 'Enabled' : 'Disabled'}</Typography>
            </Stack>
            <FormHelperText id="flag-edit-enabled-hint">{t('tech.featureFlags.enabledHint')}</FormHelperText>
          </Box>
          {opError && <Alert severity="error">{opError}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton
          variant="contained"
          onClick={onSave}
          disabled={busy || !editing.key || !editing.name}
        >
          {busy ? 'Saving…' : 'Save'}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
