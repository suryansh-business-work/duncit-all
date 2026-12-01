import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { ImportSocialFollowersInput, SocialFollowerAccount } from '../queries';
import type { FileProblem, ParsedFile } from './parse-file';

/** The server refuses more in one go (follower.import.ts); the form says so first. */
export const FILE_ROWS_MAX = 20_000;
const FILE_NAME_MAX = 200;

/** The chosen files, read. */
export interface ChosenFiles extends ParsedFile {
  names: string[];
}

export interface FollowerFileValues {
  account_id: string;
  files: ChosenFiles | null;
  whole_list: boolean;
}

export const PROBLEM_COPY: Record<FileProblem, string> = {
  EMPTY: 'marketing.followers.fileEmpty',
  FOLLOWING: 'marketing.followers.fileFollowing',
  UNREADABLE: 'marketing.followers.fileUnreadable',
};

/** What the files are called in the log. */
export const fileName = (names: readonly string[]): string => names.join(', ').slice(0, FILE_NAME_MAX);

/** What is wrong with the chosen files; null when they can be added. */
function fileError(files: ChosenFiles | null, t: Translate): string | null {
  if (!files) return t('marketing.followers.fileRequired');
  if (files.problem) return t(PROBLEM_COPY[files.problem]);
  return files.rows.length > FILE_ROWS_MAX ? t('marketing.followers.fileTooMany', { vars: { max: FILE_ROWS_MAX } }) : null;
}

/** An account, and files with followers in them. The server checks every line again. */
export const followerFileSchema = (t: Translate) =>
  z.object({
    account_id: z.string().min(1, t('marketing.followers.fileAccountRequired')),
    files: z.custom<ChosenFiles | null>().superRefine((files, ctx) => {
      const message = fileError(files, t);
      if (message) ctx.addIssue({ code: 'custom', message });
    }),
    whole_list: z.boolean(),
  });

export const followerFileInput = ({ account_id, files, whole_list }: FollowerFileValues): ImportSocialFollowersInput => ({
  account_id,
  file_name: fileName(files?.names ?? []),
  whole_list,
  rows: files?.rows ?? [],
});

export interface FollowerFileFormProps {
  /** The accounts a file can be added for. */
  accounts: readonly SocialFollowerAccount[];
  accountId: string;
  busy: boolean;
  serverError: string | null;
  onSubmit: (input: ImportSocialFollowersInput) => Promise<void>;
  onCancel: () => void;
}
