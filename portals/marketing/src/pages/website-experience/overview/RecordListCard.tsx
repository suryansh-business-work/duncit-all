import { Link as RouterLink } from 'react-router';
import { Link, List, ListItem, ListItemText, Typography } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { siteNames, STATUS_COLORS, STATUS_LABEL } from '../copy/words';
import { recordPath } from '../paths';
import type { Site, Status } from '../types';

export interface ListedRecord {
  id: string;
  name: string;
  status: Status;
  sites: Site[];
}

interface Props<R extends ListedRecord> {
  title: string;
  emptyText: string;
  records: readonly R[];
  /** Where a record opens. */
  path: string;
  /** What is said of one beside its websites: when it starts, or ends. */
  noteOf: (record: R) => string;
}

/** A few records by name, each opening its own page. */
export default function RecordListCard<R extends ListedRecord>({ title, emptyText, records, path, noteOf }: Readonly<Props<R>>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={title}>
      {records.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {emptyText}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={title}>
          {records.map((record) => (
            <ListItem key={record.id} disableGutters secondaryAction={<StatusChip status={record.status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[record.status])} />}>
              <ListItemText
                primary={
                  <Link component={RouterLink} to={recordPath(path, record.id)}>
                    {record.name}
                  </Link>
                }
                secondary={[siteNames(t, record.sites), noteOf(record)].filter(Boolean).join(' · ')}
              />
            </ListItem>
          ))}
        </List>
      )}
    </SectionCard>
  );
}
