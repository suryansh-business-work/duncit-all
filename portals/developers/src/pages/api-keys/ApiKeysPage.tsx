import { useRef, useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { useApolloTableFetch } from '@duncit/table';
import CreateKeyDialog from './CreateKeyDialog';
import ApiKeysTable from './ApiKeysTable';
import { API_KEY_SCOPES, CREATE_API_KEY, MY_API_KEYS_TABLE, REVOKE_API_KEY, type ApiKeyRow } from './queries';

export default function ApiKeysPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [createKey, createState] = useMutation<any>(CREATE_API_KEY);
  const [revokeKey] = useMutation<any>(REVOKE_API_KEY);
  const [dialogOpen, setDialogOpen] = useState(false);
  const scopesQuery = useQuery<{ apiKeyScopes: string[] }>(API_KEY_SCOPES, { skip: !dialogOpen });
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  const fetchRows = useApolloTableFetch<ApiKeyRow>(client, MY_API_KEYS_TABLE, 'myApiKeysTable');

  const onCreate = async (name: string, scopes: string[]) => {
    setOpError(null);
    try {
      // No scopes picked: leave them out so the server gives the venue API defaults.
      const variables = scopes.length > 0 ? { name, scopes } : { name };
      const { data: created } = await createKey({ variables });
      setRawKey(created?.createApiKey?.raw_key ?? null);
      refetchRef.current?.();
    } catch (e: any) {
      setOpError(e.message);
    }
  };

  const onRevoke = async (key: ApiKeyRow) => {
    setOpError(null);
    try {
      await revokeKey({ variables: { id: key.id } });
      refetchRef.current?.();
    } catch (e: any) {
      setOpError(e.message);
    }
  };

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h5" component="h1" sx={{
          fontWeight: 900
        }}>
          {t('developers.apiKeys.title')}
        </Typography>
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {t('developers.apiKeys.subtitle')}
        </Typography>
      </Box>

      {opError && <Alert severity="error">{opError}</Alert>}

      <ApiKeysTable
        fetchRows={fetchRows}
        refetchRef={refetchRef}
        toolbarActions={
          <DuncitButton
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setDialogOpen(true)}
          >
            {t('developers.apiKeys.create')}
          </DuncitButton>
        }
        onRevoke={onRevoke}
      />

      <CreateKeyDialog
        open={dialogOpen}
        busy={createState.loading}
        rawKey={rawKey}
        error={opError ?? scopesQuery.error?.message ?? null}
        scopeOptions={scopesQuery.data?.apiKeyScopes ?? []}
        onCreate={onCreate}
        onClose={() => {
          setDialogOpen(false);
          setRawKey(null);
        }}
      />
    </Stack>
  );
}
