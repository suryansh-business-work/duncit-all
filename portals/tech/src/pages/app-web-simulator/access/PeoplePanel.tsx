import { useCallback, useMemo, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../settings/forms/FormDialog';
import { BLANK_PERSON, GrantFormBody, toGrantInput, toPersonForm, type GrantForm } from './grant';
import type { PermissionGroup } from './permissions';
import { buildPersonColumns, personName } from './personColumns';
import type { AccessOverview, PersonAccess } from './queries';
import type { AccessWrites } from './useAccessWrites';

const getRowId = (row: PersonAccess) => row.id;

interface Props {
  overview: AccessOverview;
  groups: readonly PermissionGroup[];
  writes: AccessWrites;
}

/** People who were given permissions of their own. */
export default function PeoplePanel({ overview, groups, writes }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { save, remove, busy } = writes;
  const [open, setOpen] = useState<{ person: PersonAccess | null } | null>(null);
  const close = () => setOpen(null);

  const onEdit = useCallback((person: PersonAccess) => setOpen({ person }), []);
  const onRemove = useCallback(
    async (person: PersonAccess) => {
      const ok = await confirm({
        title: t('simulatorAdmin.access.removeTitle'),
        message: t('simulatorAdmin.access.removeBody', { vars: { name: personName(person) } }),
        confirmLabel: t('simulatorAdmin.access.remove'),
        destructive: true,
      });
      if (ok) await remove(person.id);
    },
    [confirm, remove, t],
  );
  const columns = useMemo(() => buildPersonColumns(t, { onEdit, onRemove }), [onEdit, onRemove, t]);
  const fetchRows = useMemo(() => clientTableFetch(overview.people, (row) => `${personName(row)} ${row.note}`, columns), [columns, overview.people]);

  const person = open?.person;
  const onSubmit = async (values: GrantForm) => {
    if (await save(toGrantInput('USER', values))) close();
  };

  return (
    <SectionCard title={t('simulatorAdmin.access.peopleTitle')} subtitle={t('simulatorAdmin.access.peopleSubtitle')}>
      <DuncitTable<PersonAccess>
        ariaLabel={t('simulatorAdmin.access.peopleTitle')}
        tableId="tech-simulator-people"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('simulatorAdmin.access.peopleEmpty')}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setOpen({ person: null })}>
            {t('simulatorAdmin.access.addPerson')}
          </DuncitButton>
        }
      />
      {open && (
        <FormDialog
          title={person ? t('simulatorAdmin.access.editPerson', { vars: { name: personName(person) } }) : t('simulatorAdmin.access.addPerson')}
          busy={busy}
          maxWidth="md"
          onClose={close}
        >
          <GrantFormBody
            subjectType="USER"
            initial={person ? toPersonForm(person) : BLANK_PERSON}
            names={person ? { [person.subject]: personName(person) } : undefined}
            groups={groups}
            busy={busy}
            onSubmit={onSubmit}
            onCancel={close}
          />
        </FormDialog>
      )}
    </SectionCard>
  );
}
