import { screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import type { RegisterVenueValues } from '@duncit/forms/schemas';

import { OwnerSection } from '@/components/venue-registration/OwnerSection';
import { renderWithProviders } from '@/utils/test-utils';

function Owner({ accountEmail }: Readonly<{ accountEmail: string }>) {
  const { control } = useForm<RegisterVenueValues>({
    defaultValues: { owner_email: accountEmail },
  });
  return <OwnerSection control={control} accountEmail={accountEmail} />;
}

describe('OwnerSection — the owner email', () => {
  it('is the account address, shown and not typed', () => {
    renderWithProviders(<Owner accountEmail="riya@duncit.com" />);
    expect(screen.getByTestId('field-owner_email').props.value).toBe('riya@duncit.com');
    expect(screen.getByTestId('field-owner_email').props.editable).toBe(false);
  });

  it('is typed by an account that holds no address', () => {
    renderWithProviders(<Owner accountEmail="" />);
    expect(screen.getByTestId('field-owner_email').props.editable).toBe(true);
  });
});
