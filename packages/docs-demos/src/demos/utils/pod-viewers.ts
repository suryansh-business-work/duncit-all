import { podViewerName, type PodViewerIdentity } from '@duncit/utils';
import { POD_DETAILS_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { defineDemo, type PackageDemo } from '../../types';

const { t } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(POD_DETAILS_BUNDLE) });

interface PodViewersMock {
  /** Rows as `podViewers` / `clubAdminPodViewers` / `regionPodViewers` return them. */
  rows: PodViewerIdentity[];
}

export const podViewersDemos: PackageDemo[] = [
  defineDemo<PodViewersMock>({
    id: 'pod-viewer-name',
    title: 'podViewerName — what the "who viewed" list calls each row, on the portals and in the app',
    note:
      'Clear a name and the @handle shows; clear both and the row reads as a deleted account. Set anonymous to true: every view made without signing in is the one "Anonymous (not signed in)" row, whatever else it carries.',
    mock: {
      rows: [
        { anonymous: false, name: 'Meera Nair', username: 'meera' },
        { anonymous: false, name: null, username: 'arjun.r' },
        { anonymous: false, name: null, username: null },
        { anonymous: true, name: null, username: null },
      ],
    },
    compute: ({ rows }) => ({ names: rows.map((row) => podViewerName(row, t)) }),
  }),
];
