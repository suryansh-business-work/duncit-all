import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';
import { NEARBY_TYPE_KEY, type NearbyAnchorType } from '@duncit/utils';
import { useTranslation } from '../i18n';

interface Props {
  list: { id: string; name: string; note: string; created_by: string; created_at: string };
  /** Who is on it. */
  members: ReadonlyArray<{ id: string; name: string; entity_type: NearbyAnchorType }>;
  /** Absent for somebody who may only read. */
  onRemove?: () => void;
}

/** One shortlist: its name, who made it and who is on it. Goes inside a `<ul>`. */
export default function ShortlistCard({ list, members, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  return (
    <Card component="li" variant="outlined" data-testid={`shortlist-${list.id}`}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="subtitle2">{list.name}</Typography>
          {onRemove ? (
            <DuncitIconButton size="small" aria-label={t('strategic.shortlist.remove', { vars: { name: list.name } })} onClick={onRemove}>
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          ) : null}
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('strategic.shortlist.by', { vars: { name: list.created_by, date: formatDate(list.created_at) } })}
        </Typography>
        {list.note ? <Typography variant="body2">{list.note}</Typography> : null}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
          {members.map(({ id, name, entity_type }) => (
            <Chip key={id} size="small" label={`${name} (${t(NEARBY_TYPE_KEY[entity_type])})`} />
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
