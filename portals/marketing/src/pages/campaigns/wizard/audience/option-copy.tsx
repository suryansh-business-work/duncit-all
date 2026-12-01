import type { HTMLAttributes, Key } from 'react';
import { ListItemText } from '@mui/material';
import type { Translator } from '@duncit/app-settings';
import { modeLabel } from '../../../audiences-page/mode';
import { audienceKindLabel, listKindLabel } from '../../labels';
import { isKept, type AudienceOption } from './audience';

type T = Translator['t'];

export const optionName = (t: T, { kind, list }: AudienceOption): string => list?.name ?? audienceKindLabel(t, kind);

/** The group a line is under: accounts, leads, ready-made, or as the campaign was saved. */
export function optionGroup(t: T, { kind, list }: AudienceOption): string {
  if (list) return listKindLabel(t, list.kind);
  return isKept(kind) ? t('marketing.campaigns.audience.kept') : t('marketing.campaigns.audience.readyMade');
}

/** "1,284 people · Live", or where a kept audience is from; nothing for a ready-made one, which is counted when it is picked. */
export function optionDetail(t: T, { kind, list }: AudienceOption): string {
  if (list) return `${t('marketing.campaigns.people', { count: list.member_count, vars: { n: list.member_count.toLocaleString() } })} · ${modeLabel(t, list.mode)}`;
  return isKept(kind) ? t('marketing.campaigns.audience.keptHint') : '';
}

/** One line of a picker: the audience's name, with how many it holds and how it updates under it. */
export function OptionLine({ t, option, ...props }: Readonly<{ t: T; option: AudienceOption } & HTMLAttributes<HTMLLIElement> & { key?: Key }>) {
  const { key, ...rest } = props;
  return (
    <li key={key} {...rest}>
      <ListItemText primary={optionName(t, option)} secondary={optionDetail(t, option)} />
    </li>
  );
}
