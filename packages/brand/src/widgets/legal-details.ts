/**
 * CMS widget `legal-details`: a published legal record (the company, or the
 * Grievance Officer), read again when the page opens. The page is built once
 * per deploy, and a corrected address must not wait for one.
 *
 * Root: the block around one record, with
 *   - `data-graphql-url` — where to POST;
 *   - `data-record` — `legalInfo` or `grievanceOfficer`;
 *   - one `[data-legal-field="<name>"]` per field holding a `<dd>`, `hidden`
 *     while the field is blank;
 *   - `[data-legal-empty]` — said while every field is blank.
 * What the page was built with stays when the record cannot be read.
 */
import { GRIEVANCE_OFFICER_SDL, LEGAL_INFO_SDL } from '@duncit/utils';
import { claimRoot, detach, postGraphql } from './dom';

const QUERIES: Readonly<Record<string, string>> = { legalInfo: LEGAL_INFO_SDL, grievanceOfficer: GRIEVANCE_OFFICER_SDL };

type LegalRecord = Record<string, string | null>;

async function refresh(root: HTMLElement, name: string, query: string): Promise<void> {
  const { data } = await postGraphql<Record<string, LegalRecord | null>>(root.dataset.graphqlUrl ?? '', query);
  const record = data?.[name];
  if (!record) return;

  const rows = [...root.querySelectorAll<HTMLElement>('[data-legal-field]')];
  for (const row of rows) {
    const value = record[String(row.dataset.legalField)]?.trim() ?? '';
    const text = row.querySelector('dd');
    if (text) text.textContent = value;
    row.hidden = value === '';
  }
  const empty = root.querySelector<HTMLElement>('[data-legal-empty]');
  if (empty) empty.hidden = rows.some((row) => !row.hidden);
}

export function mount(root: HTMLElement): void {
  const name = root.dataset.record ?? '';
  const query = QUERIES[name];
  if (!query || !claimRoot(root)) return;
  detach(refresh(root, name, query), 'legal-details');
}
