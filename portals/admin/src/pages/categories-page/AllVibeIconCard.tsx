import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  Alert,
  Divider,
  FormControlLabel,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import AppsIcon from '@mui/icons-material/Apps';
import { DuncitButton } from '@duncit/buttons';
import MediaPickerField from '../../components/MediaPickerField';
import { BRANDING, UPDATE_BRANDING, toIconLayoutInput } from '../branding-page/queries';
import { useTranslation } from '@duncit/shell';
import AllVibeIconLayout, { DEFAULT_LAYOUT, type Layout } from './AllVibeIconLayout';
import IconContrastPanel from './icon-contrast/IconContrastPanel';

/**
 * "All" vibe-tab icon — the icon shown on the synthetic "All" tab that leads the
 * home "What's your vibe" tabber (mWeb + mobile). It has no Category document of
 * its own, so the icon + its layout (position/size) are stored on the Branding
 * singleton (`home_all_vibe_icon_url` / `home_all_vibe_icon_layout`), with its
 * dark-mode twin (`home_all_vibe_icon_dark_url`) for dark mode and the selected tab.
 */
export default function AllVibeIconCard() {
  const { t } = useTranslation();
  const { data } = useQuery<any>(BRANDING, { fetchPolicy: 'cache-and-network' });
  const [updateMut] = useMutation<any>(UPDATE_BRANDING, { refetchQueries: ['Branding'] });

  const savedIcon: string = data?.branding?.home_all_vibe_icon_url ?? '';
  const savedDark: string = data?.branding?.home_all_vibe_icon_dark_url ?? '';
  const savedLayout: Layout | null = data?.branding?.home_all_vibe_icon_layout ?? null;
  const savedShowAll: boolean = data?.branding?.home_show_all_vibe_categories ?? false;

  const [value, setValue] = useState('');
  const [dark, setDark] = useState('');
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  useEffect(() => {
    setValue(savedIcon);
    setDark(savedDark);
    setLayout(savedLayout ?? DEFAULT_LAYOUT);
    setShowAll(savedShowAll);
  }, [savedIcon, savedDark, savedLayout, savedShowAll]);

  const dirty =
    value !== savedIcon ||
    dark !== savedDark ||
    showAll !== savedShowAll ||
    JSON.stringify(layout) !== JSON.stringify(savedLayout ?? DEFAULT_LAYOUT);

  const save = async () => {
    setBusy(true);
    setOpError(null);
    try {
      await updateMut({
        variables: {
          input: {
            home_all_vibe_icon_url: value,
            home_all_vibe_icon_dark_url: dark,
            home_show_all_vibe_categories: showAll,
            home_all_vibe_icon_layout: toIconLayoutInput(layout),
          },
        },
      });
      setToast(t('shell.common.saved'));
    } catch (e: any) {
      setOpError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          mb: 1.5
        }}>
        <AppsIcon color="primary" />
        <Stack>
          <Typography variant="subtitle1" sx={{
            fontWeight: 700
          }}>
            &quot;All&quot; tab icon
          </Typography>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            Icon + layout for the leading &quot;All&quot; tab in the home &quot;What&apos;s your
            vibe&quot; tabber. Applies to mWeb and the mobile app.
          </Typography>
        </Stack>
      </Stack>

      <MediaPickerField
        label={t('admin.categories.allTabIcon')}
        value={value}
        onChange={setValue}
        folder="/categories/all"
        accept="image/*"
        helperText={t('admin.branding.iconHint')}
      />

      <MediaPickerField
        label={t('admin.categories.allTabIconDark')}
        value={dark}
        onChange={setDark}
        folder="/categories/all"
        accept="image/png,image/webp"
        helperText={t('admin.categories.darkIconHint')}
      />

      <IconContrastPanel light={value} dark={dark} />

      <AllVibeIconLayout layout={layout} onChange={setLayout} />

      <Divider sx={{ my: 2 }} />

      <Stack spacing={0.5}>
        <Typography variant="subtitle2">{t('admin.categories.homeSettings')}</Typography>
        <FormControlLabel
          control={
            <Switch checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          }
          label={t('admin.categories.showAll')}
        />
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          On: the home &quot;What&apos;s your vibe&quot; tabber shows every category (with its icon),
          even ones with no pods yet. Off: only categories that currently have pods are shown.
        </Typography>
      </Stack>

      {opError && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {opError}
        </Alert>
      )}

      <Stack
        direction="row"
        sx={{
          justifyContent: "flex-end",
          mt: 1.5
        }}>
        <DuncitButton variant="contained" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save'}
        </DuncitButton>
      </Stack>

      <Snackbar
        open={!!toast}
        autoHideDuration={2500}
        onClose={() => setToast(null)}
        message={toast ?? ''}
      />
    </Paper>
  );
}
