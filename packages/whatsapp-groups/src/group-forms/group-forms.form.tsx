import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { phonesSchema, phonesOf, postSchema, singleSchema, type GroupFormMessages, type PostForm, type SingleKind, type SingleValueForm } from './group-forms.types';

export function useGroupFormMessages(): GroupFormMessages {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      required: t('marketing.waHub.formRequired'),
      tooLong: (max: number) => t('marketing.waHub.formTooLong', { vars: { max } }),
      https: t('marketing.waHub.formHttps'),
      phones: t('marketing.waHub.formPhones'),
    }),
    [t],
  );
}

interface SingleProps {
  kind: SingleKind;
  label: string;
  button: string;
  initial?: string;
  busy: boolean;
  onSubmit: (value: string) => Promise<void>;
  testId: string;
}

/** One value and one button: a new name, a description, a picture address. */
export function SingleValueForm({ kind, label, button, initial = '', busy, onSubmit, testId }: Readonly<SingleProps>) {
  const m = useGroupFormMessages();
  const schema = useMemo(() => singleSchema(m, kind), [kind, m]);
  const { control, handleSubmit } = useForm<SingleValueForm>({ resolver: zodResolver(schema), defaultValues: { value: initial } });
  return (
    <Stack component="form" noValidate direction={{ xs: 'column', sm: 'row' }} spacing={1} onSubmit={handleSubmit(({ value }) => onSubmit(value.trim()))} data-testid={testId}>
      <RhfTextField control={control} name="value" label={label} multiline={kind === 'description'} minRows={kind === 'description' ? 2 : undefined} sx={{ flex: 1 }} />
      <Box>
        <DuncitButton type="submit" variant="outlined" disabled={busy}>
          {button}
        </DuncitButton>
      </Box>
    </Stack>
  );
}

export type PeopleAction = 'add' | 'remove' | 'promote' | 'demote';

interface PeopleProps {
  busy: boolean;
  onSubmit: (action: PeopleAction, phones: string[]) => Promise<void>;
}

/** Numbers, one a line, and what to do with them. */
export function PeopleForm({ busy, onSubmit }: Readonly<PeopleProps>) {
  const { t } = useTranslation();
  const m = useGroupFormMessages();
  const schema = useMemo(() => phonesSchema(m), [m]);
  const { control, handleSubmit } = useForm<SingleValueForm>({ resolver: zodResolver(schema), defaultValues: { value: '' } });
  const act = (action: PeopleAction) => handleSubmit(({ value }) => onSubmit(action, phonesOf(value)));
  const buttons: [PeopleAction, string][] = [
    ['add', t('marketing.waHub.addMembers')],
    ['remove', t('marketing.waHub.removeMembers')],
    ['promote', t('marketing.waHub.promote')],
    ['demote', t('marketing.waHub.demote')],
  ];
  return (
    <Stack spacing={1} data-testid="wa-hub-people-form">
      <RhfTextField control={control} name="value" label={t('marketing.waHub.phones')} hint={t('marketing.waHub.phonesHint')} multiline minRows={3} />
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {buttons.map(([action, label]) => (
          <DuncitButton key={action} variant="outlined" color={action === 'remove' ? 'error' : 'primary'} disabled={busy} onClick={act(action)} data-testid={`wa-hub-people-${action}`}>
            {label}
          </DuncitButton>
        ))}
      </Stack>
    </Stack>
  );
}

interface PostProps {
  busy: boolean;
  onSubmit: (post: PostForm) => Promise<boolean>;
}

/** Words, a picture, or both, into the group. Cleared once it is sent. */
export function PostToGroupForm({ busy, onSubmit }: Readonly<PostProps>) {
  const { t } = useTranslation();
  const m = useGroupFormMessages();
  const schema = useMemo(() => postSchema(m), [m]);
  const { control, handleSubmit, reset } = useForm<PostForm>({ resolver: zodResolver(schema), defaultValues: { text: '', image_url: '' } });
  const send = handleSubmit(async (post) => {
    if (await onSubmit(post)) reset();
  });
  return (
    <Stack component="form" noValidate spacing={1} onSubmit={send} data-testid="wa-hub-post-form">
      <RhfTextField control={control} name="text" label={t('marketing.waHub.message')} multiline minRows={3} />
      <RhfTextField control={control} name="image_url" label={t('marketing.waHub.imageUrl')} />
      <Box>
        <DuncitButton type="submit" variant="contained" disabled={busy}>
          {t('marketing.waHub.send')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
