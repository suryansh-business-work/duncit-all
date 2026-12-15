import { Avatar, Box, Chip, Stack, Typography } from '@mui/material';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import EastIcon from '@mui/icons-material/East';
import CallWave from './CallWave';
import { useTranslation } from '@duncit/shell';
import { crmCallNumber, type CrmCallMotion } from '@duncit/utils';

interface Props {
  /** Caller-ID (From) — the Tech-portal Twilio number; a dash when there is none. */
  fromNumber: string | null | undefined;
  /** Destination (To) — the customer's contact number; a dash when there is none. */
  toNumber: string | null | undefined;
  /** Live status label, e.g. "Ringing…", "In call", "Call over". */
  statusLabel: string;
  tone: 'default' | 'info' | 'success' | 'warning' | 'error';
  active: boolean;
  ai?: boolean;
  /**
   * How the stage moves: a ripple while a phone rings, the speech wave once
   * both people talk. Left out, both follow `active`.
   */
  motion?: CrmCallMotion;
}

function Leg({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Box sx={{ textAlign: 'center', minWidth: 0 }}>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          fontWeight: 700,
          letterSpacing: 0.4
        }}>
        {label}
      </Typography>
      <Typography variant="body2" noWrap sx={{
        fontWeight: 700
      }}>
        {value}
      </Typography>
    </Box>
  );
}

/**
 * Shared call visual: shows the direct route From (Twilio config caller-ID) →
 * To (customer), with an AI badge in the middle for AI calls. Below: a pulsing
 * call avatar, live status chip and the speech wave (animated while active).
 */
export default function CallStage({ fromNumber, toNumber, statusLabel, tone, active, ai, motion }: Readonly<Props>) {
  const { t } = useTranslation();
  const ringing = motion ? motion === 'ringing' : active;
  const talking = motion ? motion === 'talking' : active;
  return (
    <Stack
      spacing={2}
      sx={{
        alignItems: "center",
        py: 1
      }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          justifyContent: "center",
          width: '100%'
        }}>
        <Leg label={t('crm.components.callFrom')} value={crmCallNumber(fromNumber)} />
        <Stack spacing={0.25} sx={{
          alignItems: "center"
        }}>
          <EastIcon fontSize="small" color="disabled" />
          {ai && <Chip size="small" color="primary" icon={<SmartToyIcon />} label={t('crm.aiCall.badge')} sx={{ height: 22 }} />}
        </Stack>
        <Leg label={t('crm.components.callTo')} value={crmCallNumber(toNumber)} />
      </Stack>

      <Box
        data-testid="call-stage-avatar"
        data-motion={motion ?? (active ? 'ringing' : 'still')}
        sx={{
          position: 'relative',
          '@keyframes crmCallPulse': {
            '0%': { boxShadow: '0 0 0 0 rgba(99,102,241,0.45)' },
            '70%': { boxShadow: '0 0 0 18px rgba(99,102,241,0)' },
            '100%': { boxShadow: '0 0 0 0 rgba(99,102,241,0)' },
          },
        }}
      >
        <Avatar
          sx={{
            width: 60,
            height: 60,
            bgcolor: active ? 'primary.main' : 'action.selected',
            animation: ringing ? 'crmCallPulse 1.6s infinite' : 'none',
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        >
          {ai ? <SmartToyIcon fontSize="large" /> : <PhoneInTalkIcon fontSize="large" />}
        </Avatar>
      </Box>

      <Chip color={tone} label={statusLabel} />

      <Box sx={{ width: '100%' }}>
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontWeight: 700,
            letterSpacing: 0.4
          }}>
          {ai ? t('crm.aiCall.voiceHeading') : t('crm.aiCall.liveHeading')}
        </Typography>
        <CallWave active={talking} color={ai ? '#10b981' : '#6366f1'} />
      </Box>
    </Stack>
  );
}
