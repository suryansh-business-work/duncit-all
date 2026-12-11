import { useMemo } from 'react';
import { Text } from 'tamagui';
import { CrmTelephony } from 'crm-telephony';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import {
  RECORDER_BRANDS,
  brandFolders,
  brandOfPhone,
  isPrivateRecorder,
  pickerStart,
  sourceBrand,
  type RecorderBrand,
  type RecordingSource,
} from '@/features/calls/recordingSource';
import { useTranslation } from '@/hooks/useTranslation';
import { BRAND_LABEL_KEYS, NOTE_KEYS } from './recordingSourceCopy';
import { useRecordingSource } from './useRecordingSource';

const SCOPE = 'crm-app/RecordingSourceCard';

const valueOf = (source: RecordingSource): string =>
  source.mode === 'BRAND' ? source.brand : source.mode;

const isRecorderBrand = (value: string): value is RecorderBrand =>
  (RECORDER_BRANDS as readonly string[]).includes(value);

/**
 * Settings › Call recording source: which phone recorder the call recordings
 * come from — Automatic (this phone's make), a make picked by hand, or a
 * recorder app's folder chosen with Android's folder picker.
 */
export function RecordingSourceCard() {
  const { t } = useTranslation();
  const { source, note, choose, pickFolder } = useRecordingSource();
  const phone = useMemo(() => CrmTelephony?.diagnostics() ?? null, []);
  if (!phone || !source) return null;

  const detected = brandOfPhone(phone);
  const brand = sourceBrand(source, phone);
  const options = [
    {
      value: 'AUTO',
      label: detected
        ? t('crmApp.recordingSource.auto', { vars: { brand: t(BRAND_LABEL_KEYS[detected]) } })
        : t('crmApp.recordingSource.autoUnknown'),
    },
    ...RECORDER_BRANDS.map((value) => ({ value, label: t(BRAND_LABEL_KEYS[value]) })),
    { value: 'FOLDER', label: t('crmApp.recordingSource.folder') },
  ];
  const openPicker = () =>
    fireAndForget(pickFolder(pickerStart(brand ?? detected)), logs.crmApp, SCOPE, 'pickFolder');
  const onChange = (value: string) => {
    if (value === 'FOLDER') {
      openPicker();
      return;
    }
    const next: RecordingSource = isRecorderBrand(value)
      ? { mode: 'BRAND', brand: value }
      : { mode: 'AUTO' };
    fireAndForget(choose(next), logs.crmApp, SCOPE, 'choose');
  };

  const folders = brandFolders(brand);
  const picked = source.mode === 'FOLDER' ? source : null;
  const lost = picked !== null && !CrmTelephony?.recordingFolderAccess(picked.uri);
  const privateRecorder = !picked && isPrivateRecorder(brand);
  return (
    <Card title={t('crmApp.recordingSource.title')} testID="recording-source-card">
      <Text color="$muted">{t('crmApp.recordingSource.intro')}</Text>
      <OptionPicker
        label={t('crmApp.recordingSource.label')}
        value={valueOf(source)}
        options={options}
        onChange={onChange}
        testID="recording-source-picker"
      />
      {picked ? (
        <Text testID="recording-source-folder">
          {t('crmApp.recordingSource.pickedFolder', { vars: { folder: picked.label } })}
        </Text>
      ) : null}
      {lost ? (
        <Text color="$danger" role="alert" testID="recording-source-lost">
          {t('crmApp.recordingSource.folderLost')}
        </Text>
      ) : null}
      {privateRecorder ? (
        <Text color="$warning" testID="recording-source-private">
          {t('crmApp.recordingSource.privateRecorder')}
        </Text>
      ) : null}
      {!picked && !privateRecorder ? (
        <Text color="$muted" testID="recording-source-where">
          {folders.length > 0
            ? t('crmApp.recordingSource.looksIn', { vars: { folders: folders.join(', ') } })
            : t('crmApp.recordingSource.everywhere')}
        </Text>
      ) : null}
      <DuncitButton
        label={t(
          picked ? 'crmApp.recordingSource.changeFolder' : 'crmApp.recordingSource.chooseFolder',
        )}
        onPress={openPicker}
        variant="outline"
        size="sm"
        testID="recording-source-choose"
      />
      {note ? (
        <Text color="$muted" aria-live="polite" testID="recording-source-note">
          {t(NOTE_KEYS[note])}
        </Text>
      ) : null}
    </Card>
  );
}
