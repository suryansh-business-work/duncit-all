import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { notify, useConfirm } from '@duncit/dialogs';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { PERMISSION_ROLE_LABEL } from '../copy';
import { GOOGLE_DRIVE_PERMISSIONS, REMOVE_GOOGLE_DRIVE_PERMISSION, SHARE_GOOGLE_DRIVE_FILE, type DriveFile, type DrivePermission, type DriveShareInput } from '../queries';
import GoogleDriveShareForm, { blankShareValues, toShareInput, type ShareFormValues } from '../share-form';

/** Who a permission is for: a person or group by address, a whole domain, or anyone with the link. */
const whoOf = (permission: DrivePermission): string => permission.display_name || permission.email || permission.domain || permission.type;

/**
 * Who can open the file, and — for a manager, on a file Drive lets this
 * identity share — giving and taking away access. An owner is never removed.
 */
export default function FilePermissions({ file, canManage }: Readonly<{ file: Pick<DriveFile, 'id' | 'name' | 'can_share'>; canManage: boolean }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const query = useQuery<{ googleDrivePermissions: DrivePermission[] }>(GOOGLE_DRIVE_PERMISSIONS, { variables: { file: file.id }, fetchPolicy: 'network-only' });
  const refetchQueries = [{ query: GOOGLE_DRIVE_PERMISSIONS, variables: { file: file.id } }];
  const [share, shareState] = useMutation(SHARE_GOOGLE_DRIVE_FILE, { refetchQueries, awaitRefetchQueries: true });
  const [unshare, unshareState] = useMutation(REMOVE_GOOGLE_DRIVE_PERMISSION, { refetchQueries, awaitRefetchQueries: true });
  const canChange = canManage && file.can_share;

  const onShare = async (values: ShareFormValues): Promise<boolean> => {
    const input: DriveShareInput = toShareInput(file.id, values);
    try {
      await share({ variables: { input } });
      notify(t('marketing.googleDrive.shared', { vars: { name: file.name } }), 'success');
      return true;
    } catch (error) {
      notify(parseApiError(error), 'error');
      return false;
    }
  };

  const onRemove = async (permission: DrivePermission) => {
    const vars = { who: whoOf(permission), name: file.name };
    const ok = await confirm({ title: t('marketing.googleDrive.unshareTitle'), message: t('marketing.googleDrive.unshareMessage', { vars }), confirmLabel: t('marketing.googleDrive.unshare'), destructive: true });
    if (!ok) return;
    try {
      await unshare({ variables: { file: file.id, permission_id: permission.id } });
      notify(t('marketing.googleDrive.unshared', { vars }), 'success');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return (
    <Stack spacing={1} data-testid="drive-permissions">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.googleDrive.whoHasAccess')}
      </Typography>
      {query.loading && <Loader />}
      {query.error && <Alert severity="error">{parseApiError(query.error)}</Alert>}
      <List dense disablePadding>
        {(query.data?.googleDrivePermissions ?? []).map((permission) => (
          <ListItem
            key={permission.id}
            disableGutters
            secondaryAction={
              canChange && permission.role !== 'owner' ? (
                <DuncitIconButton
                  aria-label={t('marketing.googleDrive.unshareWho', { vars: { who: whoOf(permission) } })}
                  disabled={unshareState.loading}
                  onClick={() => onRemove(permission)}
                  data-testid={`drive-unshare-${permission.id}`}
                >
                  <DeleteOutlinedIcon />
                </DuncitIconButton>
              ) : undefined
            }
          >
            <ListItemText primary={whoOf(permission)} secondary={t(PERMISSION_ROLE_LABEL[permission.role] ?? 'marketing.googleDrive.roleOther')} />
          </ListItem>
        ))}
      </List>
      {canChange && <GoogleDriveShareForm defaultValues={blankShareValues()} busy={shareState.loading} onSubmit={onShare} />}
    </Stack>
  );
}
