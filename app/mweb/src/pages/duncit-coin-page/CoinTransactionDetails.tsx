import { useNavigate } from 'react-router';
import { Box, Card, Stack, Typography, useTheme } from '@mui/material';
import CallMadeRoundedIcon from '@mui/icons-material/CallMadeRounded';
import CallReceivedRoundedIcon from '@mui/icons-material/CallReceivedRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { DuncitButton } from '@duncit/buttons';
import { coinAmountText, coinLedgerLabelKey, coinSupportDraft, coinTransactionFacts } from '@duncit/utils';
import { coinGold } from '../../theme/coinGold';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { COIN_DISC_SX } from './CoinHistoryList';
import type { CoinTransaction } from './queries';

interface Props {
  txn: CoinTransaction;
  currencySymbol: string;
}

/**
 * One coin transaction in full: the signed amount on top, every fact the row
 * has (shared with native through @duncit/utils coinTransactionFacts), and at
 * the bottom a support ticket already filled in with those facts.
 * Native twin: components/duncit-coin/CoinTransactionDetails.
 */
export default function CoinTransactionDetails({ txn, currencySymbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigate = useNavigate();
  const { formatDate, formatDateTime } = useDateFormat();
  const format = { formatDate, formatDateTime, currencySymbol };
  const credit = txn.type === 'CREDIT';
  const facts = coinTransactionFacts(txn, t, format);

  const getHelp = () => {
    const draft = coinSupportDraft(txn, t, format);
    const params = new URLSearchParams({ category: draft.category, subject: draft.subject, message: draft.message });
    navigate(`/support/tickets?${params.toString()}`);
  };

  return (
    <Stack spacing={2.5} data-testid="coin-txn-details">
      <Card sx={{ p: 2.5 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Box sx={COIN_DISC_SX}>{credit ? <CallReceivedRoundedIcon /> : <CallMadeRoundedIcon />}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              data-testid="coin-txn-amount"
              sx={{ fontSize: '2rem', fontWeight: 700, lineHeight: 1.2, color: credit ? coinGold(theme.palette.mode) : 'text.primary' }}
            >
              {coinAmountText(txn)}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {`${t(coinLedgerLabelKey(txn))} · ${formatDateTime(txn.created_at)}`}
            </Typography>
          </Box>
        </Stack>
      </Card>

      <Card sx={{ px: 2, py: 0.5 }}>
        <Box component="dl" sx={{ m: 0 }}>
          {facts.map((fact) => (
            <Stack
              key={fact.id}
              data-testid={`coin-txn-fact-${fact.id}`}
              direction="row"
              spacing={2}
              sx={{ justifyContent: 'space-between', py: 1.5, '& + &': { borderTop: 1, borderColor: 'divider' } }}
            >
              <Typography component="dt" variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>
                {fact.label}
              </Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>
                {fact.value}
              </Typography>
            </Stack>
          ))}
        </Box>
      </Card>

      <Stack spacing={1}>
        <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t('mweb.coin.needHelp')}
        </Typography>
        <DuncitButton
          variant="contained"
          startIcon={<SupportAgentRoundedIcon />}
          onClick={getHelp}
          data-testid="coin-txn-get-help"
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('mweb.coin.getHelp')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
