/**
 * Step 2 of a code check: the Aadhaar OTP, or the phone / WhatsApp code. The MUI
 * and the Tamagui step take these same props and differ only in how they draw.
 * Each adds its own `control` and `note`: the native app resolves its own
 * react-hook-form and React types, so those cannot be typed here.
 */
export interface OtpStepProps {
  busy: boolean;
  /** Where the code went: the Aadhaar as XXXX XXXX 1234, or the masked phone number. */
  sentTo: string;
  onSubmit: () => void;
  onChangeNumber: () => void;
  /** The phone / WhatsApp cards reuse this step under their own test ids and copy. */
  testIdPrefix?: string;
  sentKey?: string;
  backKey?: string;
}

export interface OtpStepCopy {
  testIdPrefix: string;
  sentKey: string;
  backKey: string;
}

/** The step's test-id prefix and copy: the Aadhaar ones unless a card names its own. */
export function otpStepCopy(props: Readonly<Pick<OtpStepProps, 'testIdPrefix' | 'sentKey' | 'backKey'>>): OtpStepCopy {
  return {
    testIdPrefix: props.testIdPrefix ?? 'verification-aadhaar',
    sentKey: props.sentKey ?? 'verification.otpSent',
    backKey: props.backKey ?? 'verification.changeNumber',
  };
}
