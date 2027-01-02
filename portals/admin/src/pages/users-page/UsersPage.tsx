import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat } from '@duncit/app-settings';
import { CREATE_USER, ROLES, USERS_TABLE, type UserRow } from './queries';
import { blankForm, genPassword, type CreateForm } from './helpers';
import { getUsersColumns } from './columns';
import { hasDataIssues } from './columns/issues';
import CreateUserDialog from './CreateUserDialog';
import { createUserSchema, toCreateUserInput } from './create-user.form';
import { useTranslation } from '@duncit/shell';
import { usePlatformText } from '@duncit/ui';
import ShareLiveLinkButton from '../live-users/share/ShareLiveLinkButton';

const getUserRowId = (u: UserRow) => u.user_id;

/** How strongly a row with data issues is tinted — the same weight as the other tinted admin tables. */
const ISSUE_ROW_TINT = 0.14;

export default function UsersPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigate = useNavigate();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(blankForm);
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const { formatDate, formatDateTime } = useDateFormat();
  // Last Activity reads in the Admin Panel's configured zone, whatever the browser's.
  const { formatDateTime: formatActivityAt } = useDateFormat({ timeZoneAware: true });
  const platformText = usePlatformText();

  const { data: rolesData } = useQuery<any>(ROLES);
  const [createUser] = useMutation<any>(CREATE_USER);
  const roles = rolesData?.roles ?? [];

  const fetchRows = useApolloTableFetch<UserRow>(client, USERS_TABLE, 'usersTable');

  const openCreate = () => {
    setForm({ ...blankForm, password: genPassword() });
    setOpError(null);
    setOpen(true);
  };

  const submit = async (values: CreateForm) => {
    setBusy(true);
    setOpError(null);
    try {
      const valid = createUserSchema.parse(values);
      await createUser({
        variables: {
          input: toCreateUserInput(valid),
        },
      });
      setOpen(false);
      refetchRef.current?.();
    } catch (e: any) {
      setOpError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const columns = useMemo(() => {
    const roleOptions = roles.map((r: any) => ({ value: r.key, label: r.name }));
    return getUsersColumns({ formatDate, formatDateTime, formatActivityAt, roleOptions, platformText, t });
  }, [formatDate, formatDateTime, formatActivityAt, roles, platformText]);

  // An account with missing, duplicate or mismatched contact data reads red; its chips say why.
  const getRowStyle = useCallback(
    (u: UserRow) => (hasDataIssues(u) ? { backgroundColor: alpha(theme.palette.error.main, ISSUE_ROW_TINT) } : undefined),
    [theme]
  );

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" component="h1">{t('admin.users.title')}</Typography>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t('admin.users.subtitle')}
          </Typography>
        </Box>
        <ShareLiveLinkButton />
      </Stack>

      <DuncitTable<UserRow>
        ariaLabel={t('admin.users.title')}
        tableId="admin-users"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getUserRowId}
        getRowStyle={getRowStyle}
        onRowClick={(u) => navigate(`/users/${u.user_id}`)}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={openCreate} data-testid="admin-users-create">
            {t('admin.users.create')}
          </DuncitButton>
        }
        emptyText={t('admin.users.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('admin.users.searchPlaceholder')}
        refetchRef={refetchRef}
      />

      <CreateUserDialog
        open={open}
        onClose={() => setOpen(false)}
        form={form}
        showPwd={showPwd}
        setShowPwd={setShowPwd}
        busy={busy}
        opError={opError}
        onSubmit={submit}
        roles={roles}
      />
    </Stack>
  );
}
