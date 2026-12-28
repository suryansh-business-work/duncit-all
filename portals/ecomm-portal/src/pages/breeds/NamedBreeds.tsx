import { useMutation } from '@apollo/client/react';
import { Chip, List, ListItem, ListItemText, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { runAction } from '../../lib/actions';
import { DISMISS_NAMED_BREED, STORE_BREEDS, type NamedBreed } from '../../queries/breeds';
import { BREED_PET_KEYS } from './breed-form';

interface NamedBreedsProps {
  names: readonly NamedBreed[];
  /** Start a new breed from this name. */
  onList: (named: NamedBreed) => void;
}

/** What shoppers typed under "Other": add it to the list, or drop a name that is no breed. */
export default function NamedBreeds({ names, onList }: Readonly<NamedBreedsProps>) {
  const { t } = useTranslation();
  const [dismiss, { loading }] = useMutation(DISMISS_NAMED_BREED, { refetchQueries: [STORE_BREEDS], awaitRefetchQueries: true });
  if (names.length === 0) return null;
  const drop = ({ name, pet }: NamedBreed) => runAction(() => dismiss({ variables: { name, pet } }), t('ecommPortal.breeds.namedDismissed'));
  return (
    <Paper variant="outlined" component="section" aria-label={t('ecommPortal.breeds.namedTitle')} sx={{ p: 2 }}>
      <Typography variant="h6" component="h2">
        {t('ecommPortal.breeds.namedTitle')}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('ecommPortal.breeds.namedHint')}
      </Typography>
      <List dense>
        {names.map((named) => (
          <ListItem key={`${named.pet}:${named.name}`} disableGutters sx={{ flexWrap: 'wrap', gap: 1 }}>
            <ListItemText primary={named.name} secondary={t('ecommPortal.breeds.namedCount', { count: named.count })} />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Chip size="small" variant="outlined" label={t(BREED_PET_KEYS[named.pet])} />
              <DuncitButton size="small" variant="outlined" disabled={loading} onClick={() => onList(named)} aria-label={t('ecommPortal.breeds.namedAddOne', { vars: { name: named.name } })}>
                {t('ecommPortal.breeds.namedAdd')}
              </DuncitButton>
              <DuncitButton size="small" disabled={loading} onClick={() => drop(named)} aria-label={t('ecommPortal.breeds.namedDismissOne', { vars: { name: named.name } })}>
                {t('ecommPortal.breeds.namedDismiss')}
              </DuncitButton>
            </Stack>
          </ListItem>
        ))}
      </List>
    </Paper>
  );
}
