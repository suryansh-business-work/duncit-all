import { Fragment } from 'react';
import { Link } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { ID_DOCUMENTS, type IdDocumentValue } from './idDocuments';

interface Props {
  docs: readonly IdDocumentValue[] | null | undefined;
  /** The host review lays its rows out inline; the Club Admin review stacks them. */
  inline?: boolean;
}

/** Each switched-on ID document's number and scan, as a reviewer reads them. Nothing when none is on. */
export default function IdDocumentsReview({ docs, inline = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const layout = inline ? ({ variant: 'inline', labelWidth: 120 } as const) : {};

  return (
    <>
      {ID_DOCUMENTS.map((config) => {
        const doc = docs?.find((entry) => entry.kind === config.kind);
        if (!doc) return null;
        const scan = doc.image_url ? (
          <Link href={doc.image_url} target="_blank" rel="noopener noreferrer">
            {t('onboarding.hosts.viewDocument')}
          </Link>
        ) : (
          '—'
        );
        return (
          <Fragment key={config.kind}>
            <InfoRow {...layout} label={t(config.numberKey)} value={doc.number || '—'} />
            <InfoRow {...layout} label={t(config.imageKey)} value={scan} />
          </Fragment>
        );
      })}
    </>
  );
}
