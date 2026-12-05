import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Dialog, DialogActions, DialogContent, DialogTitle, useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import { categoryFieldErrors, serverFieldError } from '../category/category.validation';
import { levelLabel, type DialogState } from './constants';
import CategoryFormTabs from './CategoryFormTabs';
import CategoryFormPanels from './CategoryFormPanels';
import { defaultExpanded, errorCounts, sectionsFor, tabsFor, type SectionId, type TabId } from './formLayout';

interface Props {
  dialog: DialogState | null;
  setDialog: (d: DialogState | null) => void;
  busy: boolean;
  opError: string | null;
  onSubmit: () => void;
}

/** The URL key the dialog's tab lives under, apart from the media picker's own. */
const TAB_PARAM = 'selectedtab_category';

/** The open dialog. Keyed by record, so a fresh open starts with no errors shown. */
function CategoryFormBody({
  dialog,
  setDialog,
  busy,
  opError,
  onSubmit,
  closing,
}: Readonly<Props & { dialog: DialogState; closing: boolean }>) {
  const { t } = useTranslation();
  const { level, form } = dialog;
  // The strip draws its own labels; these items only tell the URL hook which tabs exist.
  const items = useMemo<DuncitTabItem<TabId>[]>(() => tabsFor(level).map((value) => ({ value, label: value })), [level]);
  const tabIds = items.map((item) => item.value);
  const tabs = useTabParam<TabId>({ items, fallback: 'general', param: TAB_PARAM });
  const [showErrors, setShowErrors] = useState(false);
  const [expanded, setExpanded] = useState<Set<SectionId>>(() => defaultExpanded(level));

  // Client errors only once a save was tried, then live, so fixing a field clears its red.
  const clientErrors = showErrors ? categoryFieldErrors(form, level, t) : {};
  // A server refusal pinned on a field holds only for the value it refused.
  const [refusedName, setRefusedName] = useState<string | null>(null);
  const pinned = serverFieldError(opError, t);
  const pinnedToField = Object.keys(pinned).length > 0;
  const serverErrors = pinnedToField && refusedName === form.name ? pinned : {};
  const errors = { ...clientErrors, ...serverErrors };
  const counts = errorCounts(level, errors);
  const total = Object.keys(clientErrors).length;
  const banner = pinnedToField ? null : opError;

  /** Open the first tab holding an error, and every section holding one. */
  const reveal = (found: Record<string, string>) => {
    const { bySection, byTab } = errorCounts(level, found);
    const firstTab = tabIds.find((tab) => (byTab[tab] ?? 0) > 0);
    if (firstTab) tabs.onChange(firstTab);
    const bad = sectionsFor(level).filter((s) => (bySection[s.id] ?? 0) > 0).map((s) => s.id);
    setExpanded((prev) => new Set([...prev, ...bad]));
  };

  // Only a NEW server answer may move the admin to its field. `reveal` and `t`
  // are rebuilt every render, so the effect reads them through a ref.
  const latest = useRef({ reveal, t, name: form.name });
  latest.current = { reveal, t, name: form.name };
  useEffect(() => {
    const found = serverFieldError(opError, latest.current.t);
    if (Object.keys(found).length === 0) return;
    setRefusedName(latest.current.name);
    latest.current.reveal(found);
  }, [opError]);

  const save = () => {
    const found = categoryFieldErrors(form, level, t);
    if (Object.keys(found).length > 0) {
      setShowErrors(true);
      reveal(found);
      return;
    }
    onSubmit();
  };

  const toggle = (id: SectionId, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <DialogTitle sx={{ pb: 1 }}>
        {form.id ? 'Edit' : 'New'} {levelLabel(level)}
      </DialogTitle>
      <Box sx={{ px: { xs: 1, sm: 3 }, borderBottom: 1, borderColor: 'divider' }}>
        <CategoryFormTabs tabs={tabIds} state={tabs} errorsByTab={counts.byTab} />
      </Box>
      <DialogContent sx={{ pt: 2.5, minHeight: { sm: 440 } }}>
        {total > 0 && (
          <Alert severity="error" sx={{ mb: 2 }} data-testid="category-form-summary">
            {t('admin.categories.form.summary', { vars: { count: total } })}
          </Alert>
        )}
        {banner && (
          <Alert severity="error" sx={{ mb: 2 }} data-testid="category-form-error">
            {banner}
          </Alert>
        )}
        <CategoryFormPanels
          dialog={dialog}
          setDialog={setDialog}
          tabs={tabIds}
          activeTab={tabs.value}
          errors={errors}
          errorsBySection={counts.bySection}
          expanded={expanded}
          onToggle={toggle}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, borderTop: 1, borderColor: 'divider' }}>
        <DuncitButton onClick={() => setDialog(null)}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton variant="contained" onClick={save} disabled={busy || closing} data-testid="category-form-save">
          {busy ? t('shell.common.saving') : t('shell.common.save')}
        </DuncitButton>
      </DialogActions>
    </>
  );
}

export default function CategoryFormDialog(props: Readonly<Props>) {
  const { dialog, setDialog } = props;
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  // While the dialog fades out it keeps showing the last form, with Save switched off,
  // so it never collapses to an empty box and a second press cannot save twice.
  const [last, setLast] = useState(dialog);
  if (dialog && dialog !== last) setLast(dialog);
  const shown = dialog ?? last;
  return (
    <Dialog
      open={!!dialog?.open}
      onClose={() => setDialog(null)}
      fullWidth
      maxWidth="md"
      fullScreen={phone}
      scroll="paper"
      data-testid="category-form-dialog"
      slotProps={{ transition: { onExited: () => setLast(null) } }}
    >
      {shown && (
        <CategoryFormBody
          key={`${shown.level}:${shown.form.id ?? 'new'}`}
          {...props}
          dialog={shown}
          closing={!dialog}
        />
      )}
    </Dialog>
  );
}
