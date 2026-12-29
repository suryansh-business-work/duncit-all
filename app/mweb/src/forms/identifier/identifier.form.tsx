import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import IdentifierField from '../../components/auth-ui/IdentifierField';
import JoinedCard from '../../components/auth-ui/JoinedCard';
import { useTranslation } from '../../i18n/useTranslation';
import { makeIdentifierSchema, type IdentifierValues } from './identifier.types';

interface Props {
  /** What the box held before, when the person came back to change it. */
  initialValues: IdentifierValues;
  onSubmit: (values: IdentifierValues) => void;
}

/**
 * Step one of sign-in: one box for a mobile number or an email address. What was
 * typed decides the next step.
 */
export default function IdentifierForm({ initialValues, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<IdentifierValues, unknown, IdentifierValues>({
    defaultValues: initialValues,
    resolver: zodResolver(makeIdentifierSchema(t)) as unknown as Resolver<
      IdentifierValues,
      unknown,
      IdentifierValues
    >,
  });

  return (
    <form data-testid="identifier-form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Stack spacing={2}>
        <JoinedCard
          messages={[{ id: 'identifier-error', text: errors.identifier?.message, tone: 'error' }]}
        >
          <IdentifierField
            control={control}
            name="identifier"
            dialName="phoneExtension"
            describedBy="identifier-error"
          />
        </JoinedCard>
        <AuthSubmit data-testid="identifier-submit">{t('mweb.quickAuth.continue')}</AuthSubmit>
      </Stack>
    </form>
  );
}
