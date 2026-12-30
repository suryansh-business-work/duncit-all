import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { CodeEntry, SendingCode } from '@/components/auth-code';
import { OtpBoxes } from '@/components/auth-code/OtpBoxes';
import { renderWithProviders } from '@/utils/test-utils';

function Boxes({ hasError = false }: Readonly<{ hasError?: boolean }>) {
  const [value, setValue] = useState('');
  return <OtpBoxes value={value} onChange={setValue} label="6 digit code" hasError={hasError} />;
}

const fire = async (event: string, ...args: unknown[]) => {
  await act(async () => {
    fireEvent(screen.getByTestId('field-otp'), event, ...args);
  });
};

const edge = (position: number) => {
  const { style } = screen.getByTestId(`otp-box-${position}`).props;
  return Object.assign({}, ...[style].flat()) as { borderTopWidth?: number };
};

describe('OtpBoxes', () => {
  it('keeps digits only, never more than a code, one in each box', async () => {
    renderWithProviders(<Boxes />);
    await fire('changeText', '12ab34 5678');

    expect(screen.getByTestId('field-otp').props.value).toBe('123456');
    expect(screen.getByTestId('otp-box-0')).toHaveTextContent('1');
    expect(screen.getByTestId('otp-box-5')).toHaveTextContent('6');
  });

  it('thickens the box the next digit goes in while the input is focused', async () => {
    renderWithProviders(<Boxes />);
    await fire('changeText', '12');
    expect(edge(2).borderTopWidth).toBe(1);

    await fire('focus');
    expect(edge(2).borderTopWidth).toBe(2);
    expect(edge(3).borderTopWidth).toBe(1);

    await fire('blur');
    expect(edge(2).borderTopWidth).toBe(1);
  });

  it('keeps the caret on the last box once the code is full, and reports a refusal', async () => {
    renderWithProviders(<Boxes hasError />);
    await fire('changeText', '123456');
    await fire('focus');

    expect(edge(5).borderTopWidth).toBe(2);
    expect(screen.getByTestId('field-otp').props['aria-invalid']).toBe(true);
  });
});

describe('SendingCode', () => {
  it('says which channel the code is going by', () => {
    renderWithProviders(<SendingCode destination="riya@duncit.com" channel="EMAIL" />);
    expect(screen.getByTestId('sending-code')).toHaveTextContent(/To riya@duncit.com by email/);

    renderWithProviders(<SendingCode destination="+91 9845012345" channel="PHONE" />);
    expect(screen.getByTestId('sending-code')).toHaveTextContent(/on WhatsApp/);
  });
});

describe('CodeEntry', () => {
  const timer = {
    clock: { resendIn: 0, expiresIn: null },
    waiting: false,
    resendText: (idle: string) => idle,
    sent: jest.fn(),
    refused: jest.fn(),
    clear: jest.fn(),
  };
  const entry = (busy: boolean, onComplete: (code: string) => void) => (
    <CodeEntry
      title="OTP sent"
      body="To your number"
      timer={timer}
      testCode={null}
      error={null}
      busy={busy}
      resending={false}
      onResend={jest.fn()}
      onComplete={onComplete}
    />
  );

  it('submits itself on the sixth digit', async () => {
    const onComplete = jest.fn();
    renderWithProviders(entry(false, onComplete));
    await fire('changeText', '12345');
    expect(onComplete).not.toHaveBeenCalled();

    await fire('changeText', '123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
    expect(screen.queryByTestId('code-busy')).toBeNull();
    expect(screen.queryByTestId('code-test')).toBeNull();
  });

  it('shows that it is checking, and sends nothing again, while busy', async () => {
    const onComplete = jest.fn();
    renderWithProviders(entry(true, onComplete));
    expect(screen.getByTestId('code-busy')).toBeOnTheScreen();

    await fire('changeText', '123456');
    expect(onComplete).not.toHaveBeenCalled();
  });
});
