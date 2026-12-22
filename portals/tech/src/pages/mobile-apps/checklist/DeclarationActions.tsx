import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { StoreChecklist, StoreChecklistItem } from './queries';
import type { DeclarationKey } from './useStoreChecklist';

const DECLARATION_OF: Record<string, DeclarationKey> = {
  android_content_rating: 'CONTENT_RATING',
  android_data_safety: 'DATA_SAFETY',
  android_ad_id: 'AD_ID',
};

interface Props {
  item: StoreChecklistItem;
  declarations: StoreChecklist['declarations'];
  busy: boolean;
  onDeclare: (key: DeclarationKey, done: boolean, adId?: 'USES' | 'NONE') => void;
}

const recordedAt = (key: DeclarationKey, declarations: NonNullable<StoreChecklist['declarations']>): boolean => {
  if (key === 'CONTENT_RATING') return Boolean(declarations.content_rating_at);
  if (key === 'DATA_SAFETY') return Boolean(declarations.data_safety_at);
  return declarations.ad_id !== 'UNSET';
};

/**
 * What a person can do about a Google Play declaration. Play cannot be asked,
 * so the person answers in the Play Console and records here that they did;
 * a declaration the app already had when it went live needs nothing.
 */
export function DeclarationActions({ item, declarations, busy, onDeclare }: Readonly<Props>) {
  const { t } = useTranslation();
  const key = DECLARATION_OF[item.key];
  if (!key || !declarations) return null;
  const recorded = recordedAt(key, declarations);
  return (
    <Stack spacing={0.5} sx={{ mt: 1 }} data-testid={`declare-${item.key}`}>
      {item.status !== 'PASS' && (
        <Typography variant="caption" color="text.secondary">
          {t('techMobile.declarationHint')}
        </Typography>
      )}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        {key === 'AD_ID' ? (
          <>
            <DuncitButton size="small" disabled={busy} onClick={() => onDeclare(key, true, 'USES')}>
              {t('techMobile.declarationUses')}
            </DuncitButton>
            <DuncitButton size="small" disabled={busy} onClick={() => onDeclare(key, true, 'NONE')}>
              {t('techMobile.declarationNone')}
            </DuncitButton>
          </>
        ) : (
          !recorded && (
            <DuncitButton size="small" disabled={busy} onClick={() => onDeclare(key, true)}>
              {t('techMobile.declarationDone')}
            </DuncitButton>
          )
        )}
        {recorded && (
          <DuncitButton size="small" color="inherit" disabled={busy} onClick={() => onDeclare(key, false)}>
            {t('techMobile.declarationTakeBack')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
