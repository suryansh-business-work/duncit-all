import type { PageOption, RecordOption, ResultOption, SearchGroup } from './types';

/** One heading and the rows under it. `total` is how many matched in all (records only). */
export interface ResultSection {
  id: string;
  heading: string;
  /** The console the group's records belong to, shown beside the heading. */
  portalName?: string;
  total?: number;
  options: ResultOption[];
}

export const recordOptions = (group: SearchGroup): RecordOption[] =>
  group.hits.map((hit) => ({
    kind: 'record',
    id: `${group.provider}:${hit.id}`,
    title: hit.title,
    subtitle: hit.subtitle,
    path: hit.path,
    portal: hit.portal,
    url: hit.url,
  }));

/** The server's groups as sections; `heading` turns an entity into its (translated) name. */
export function groupSections(groups: readonly SearchGroup[], heading: (group: SearchGroup) => string): ResultSection[] {
  return groups
    .filter((group) => group.hits.length > 0)
    .map((group) => ({
      id: group.provider,
      heading: heading(group),
      portalName: group.portal_name,
      total: group.total,
      options: recordOptions(group),
    }));
}

export function pageSections(here: readonly PageOption[], others: readonly PageOption[], headings: { here: string; others: string }): ResultSection[] {
  return [
    { id: 'pages-here', heading: headings.here, options: [...here] },
    { id: 'pages-others', heading: headings.others, options: [...others] },
  ].filter((section) => section.options.length > 0);
}

/** Every row in reading order — what the arrow keys walk through. */
export const flatten = (sections: readonly ResultSection[]): ResultOption[] => sections.flatMap((section) => section.options);
