import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { useState } from 'react';
import type { OtpTimerView } from '@duncit/app-settings';

import JoinedCard from '../JoinedCard';
import IdentifierField from '../IdentifierField';
import JoinedField from '../JoinedField';
import OtpBoxes from '../OtpBoxes';
import OtpCodeStep from '../OtpCodeStep';

const timer = {
  clock: { expiresIn: null, resendIn: 0 },
  waiting: false,
  resendText: (label: string) => label,
} as unknown as OtpTimerView;

describe('JoinedField', () => {
  function Secret() {
    const { control } = useForm({ defaultValues: { password: 'hunter22' } });
    return (
      <JoinedCard messages={[{ id: 'password-hint', text: 'Keep it safe', tone: 'hint' }]}>
        <JoinedField control={control} name="password" type="password" label="Password" icon={null} />
      </JoinedCard>
    );
  }

  it('shows and hides a password, saying which it will do', () => {
    render(<Secret />);
    const box = screen.getByTestId('field-password');
    expect(box).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(box).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(box).toHaveAttribute('type', 'password');
    expect(screen.getByRole('status')).toHaveTextContent('Keep it safe');
  });
});

describe('IdentifierField', () => {
  function Row({ emptyIcon }: Readonly<{ emptyIcon?: 'mail' }>) {
    const { control } = useForm({ defaultValues: { identifier: '', phoneExtension: '+91' } });
    return <IdentifierField control={control} name="identifier" dialName="phoneExtension" emptyIcon={emptyIcon} />;
  }
  const type = (value: string) =>
    fireEvent.change(screen.getByTestId('field-identifier'), { target: { value } });

  it('shows a person until what is typed says what it is', async () => {
    render(<Row />);
    expect(screen.getByTestId('PersonOutlineRoundedIcon')).toBeInTheDocument();
    type('riya@duncit.com');
    await waitFor(() => expect(screen.getByTestId('MailOutlineRoundedIcon')).toBeInTheDocument());
    type('98450');
    await waitFor(() => expect(screen.getByTestId('PhoneIphoneRoundedIcon')).toBeInTheDocument());
  });

  it('shows the letter where a name row already has the person', () => {
    render(<Row emptyIcon="mail" />);
    expect(screen.getByTestId('MailOutlineRoundedIcon')).toBeInTheDocument();
    expect(screen.queryByTestId('PersonOutlineRoundedIcon')).not.toBeInTheDocument();
  });
});

describe('OtpBoxes', () => {
  function Boxes() {
    const [value, setValue] = useState('');
    return <OtpBoxes label="Code" value={value} onChange={setValue} />;
  }

  it('marks the box the next digit lands in only while the input has focus', () => {
    render(<Boxes />);
    const input = screen.getByTestId('field-otp');
    fireEvent.focus(input);
    expect(screen.getByTestId('otp-box-0')).toHaveAttribute('data-current');
    fireEvent.change(input, { target: { value: '12' } });
    expect(screen.getByTestId('otp-box-1')).toHaveTextContent('2');
    expect(screen.getByTestId('otp-box-2')).toHaveAttribute('data-current');
    fireEvent.blur(input);
    expect(screen.getByTestId('otp-box-2')).not.toHaveAttribute('data-current');
  });

  it('keeps the ring on the last box once every digit is in', () => {
    render(<Boxes />);
    const input = screen.getByTestId('field-otp');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1234567' } });
    expect(input).toHaveValue('123456');
    expect(screen.getByTestId('otp-box-5')).toHaveAttribute('data-current');
  });
});

describe('OtpCodeStep', () => {
  it('says what is wrong when a short code is submitted, and sends nothing', async () => {
    const onComplete = vi.fn();
    render(
      <OtpCodeStep
        title="OTP sent"
        body="Enter it"
        testCode={null}
        verifying={false}
        resending={false}
        timer={timer}
        onComplete={onComplete}
        onResend={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByTestId('field-otp'), { target: { value: '12' } });
    fireEvent.submit(screen.getByTestId('otp-step'));
    expect(await screen.findByTestId('otp-error')).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('field-otp')).toHaveAttribute('aria-invalid', 'true'));
  });
});
