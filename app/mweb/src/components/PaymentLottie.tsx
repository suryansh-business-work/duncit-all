import { Box, keyframes } from '@mui/material';
import { semantic } from '@duncit/auth-tokens';
import { useTranslation } from '../i18n/useTranslation';
import { REDUCED_MOTION } from '../theme/motion';

interface Props {
  variant: 'processing' | 'success';
  size?: number;
  /** Screen-reader name for the success tick when it is not a payment
   * (e.g. an email just verified). Defaults to "Payment successful". */
  label?: string;
}

// The checkmark is a fixed brand-success green regardless of colour mode —
// same value as the theme's success token, named once here so it's not
// repeated inline across the circle + check strokes below.
const SUCCESS_STROKE = semantic.success;

const bounce = keyframes`
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.5; }
  40% { transform: scale(1); opacity: 1; }
`;

const drawCircle = keyframes`
  from { stroke-dashoffset: 166; }
  to { stroke-dashoffset: 0; }
`;

const drawCheck = keyframes`
  from { stroke-dashoffset: 48; }
  to { stroke-dashoffset: 0; }
`;

const popIn = keyframes`
  0% { transform: scale(0.6); opacity: 0; }
  60% { transform: scale(1.05); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
`;

function ProcessingDots({ size }: Readonly<{ size: number }>) {
  const { t } = useTranslation();
  const dot = size * 0.18;
  return (
    <Box
      data-testid="payment-lottie-processing"
      role="img"
      aria-label={t('mweb.paymentLottie.processingPayment')}
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: `${dot * 0.55}px`,
        height: size * 0.4,
        width: size,
        mx: 'auto',
      }}
    >
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          sx={{
            width: dot,
            height: dot,
            borderRadius: '50%',
            bgcolor: 'primary.main',
            animation: `${bounce} 1.2s infinite ease-in-out`,
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
    </Box>
  );
}

function SuccessCheck({ size, label }: Readonly<{ size: number; label?: string }>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="payment-lottie-success"
      role="img"
      aria-label={label ?? t('mweb.paymentLottie.paymentSuccessful')}
      sx={{
        width: size,
        height: size,
        mx: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: `${popIn} 480ms cubic-bezier(.2,.8,.2,1) both`,
        [REDUCED_MOTION]: { animation: 'none' },
      }}
    >
      <Box
        component="svg"
        viewBox="0 0 60 60"
        sx={{ width: '100%', height: '100%' }}
      >
        <Box
          component="circle"
          cx={30}
          cy={30}
          r={26}
          fill="none"
          stroke={SUCCESS_STROKE}
          strokeWidth={4}
          strokeLinecap="round"
          sx={{
            strokeDasharray: 166,
            strokeDashoffset: 166,
            transformOrigin: 'center',
            transform: 'rotate(-90deg)',
            animation: `${drawCircle} 600ms ease-out forwards`,
            [REDUCED_MOTION]: { animation: 'none', strokeDashoffset: 0 },
          }}
        />
        <Box
          component="path"
          d="M18 31 L27 40 L43 22"
          fill="none"
          stroke={SUCCESS_STROKE}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          sx={{
            strokeDasharray: 48,
            strokeDashoffset: 48,
            animation: `${drawCheck} 360ms 480ms ease-out forwards`,
            [REDUCED_MOTION]: { animation: 'none', strokeDashoffset: 0 },
          }}
        />
      </Box>
    </Box>
  );
}

export default function PaymentLottie({ variant, size = 120, label }: Props) {
  return variant === 'success' ? (
    <SuccessCheck size={size} label={label} />
  ) : (
    <ProcessingDots size={size} />
  );
}
