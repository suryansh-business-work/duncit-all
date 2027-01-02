import { useCallback } from 'react';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { DetailSkeleton } from '@/components/Skeleton';
import { useVerifications, type Verification } from '@/hooks/useVerifications';
import { useKycActions } from '@/hooks/useKycActions';
import { useVerificationOptions } from '@/hooks/useVerificationOptions';
import { useNumberVerification } from '@/hooks/useNumberVerification';
import { isContactField, VERIFICATION_LABEL_KEYS } from '@duncit/verification';
import { spacing } from '@duncit/auth-tokens';

import { AadhaarOtpCard } from './AadhaarOtpCard';
import { AddressCard } from './AddressCard';
import { BankAccountCard } from './BankAccountCard';
import { ContactNumberCard } from './ContactNumberCard';
import { DocumentNumberCard } from './DocumentNumberCard';
import { EmailCard } from './EmailCard';
import { CardOpenContext } from './VerificationCard';
import { VerificationRows } from './VerificationRows';
import { IdentityCard } from './IdentityCard';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Verification — Identity is a document upload, Address a structured form,
 * Email a terminal app chip, the phone and WhatsApp numbers a code by SMS /
 * WhatsApp, Aadhaar and PAN a number with the card, and the
 * bank account / UPI Razorpay's ₹1 check. RN twin of mWeb's VerificationPage. */
export function VerificationScreen() {
  const { t } = useTranslation();
  const {
    items,
    isLoading,
    busyType,
    docError,
    uploadIdentityImage,
    uploadIdentityPdf,
    submitAddress,
    reload,
  } = useVerifications();
  const kyc = useKycActions(reload);
  const options = useVerificationOptions();
  const numbers = useNumberVerification(reload);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const check = useRoute<RouteProp<RootStackParamList, 'Verification'>>().params?.check;
  const selected = items.find((item) => item.type === check);
  // A check's page is a screen of its own: the list re-reads when it is back.
  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
    }, [reload]),
  );

  if (isLoading && items.length === 0) {
    return (
      <StackScreen header title={t('verification.title')} testID="verification-screen">
        <DetailSkeleton testID="verification-loading" />
      </StackScreen>
    );
  }

  const renderCard = (item: Verification) => {
    if (item.type === 'IDENTITY') {
      return (
        <IdentityCard
          key={item.type}
          item={item}
          busy={busyType === 'IDENTITY'}
          docError={docError}
          onPickImage={() => {
            uploadIdentityImage().catch(() => undefined);
          }}
          onPickPdf={() => {
            uploadIdentityPdf().catch(() => undefined);
          }}
        />
      );
    }
    if (item.type === 'ADDRESS') {
      return (
        <AddressCard
          key={item.type}
          item={item}
          busy={busyType === 'ADDRESS'}
          onSubmit={(values) => {
            submitAddress(values).catch(() => undefined);
          }}
        />
      );
    }
    if (item.type === 'AADHAAR' && options?.aadhaar_otp) {
      return (
        <AadhaarOtpCard
          key={item.type}
          item={item}
          busy={kyc.busyType === 'AADHAAR'}
          onPickImage={kyc.pickImage}
          onPickPdf={kyc.pickPdf}
          onSubmitCard={(value, doc) => kyc.submitDocumentNumber('AADHAAR', value, doc)}
          onRequestOtp={kyc.requestAadhaarOtp}
          onVerifyOtp={kyc.verifyAadhaarOtp}
        />
      );
    }
    if (item.type === 'AADHAAR' || item.type === 'PAN') {
      const kind = item.type === 'AADHAAR' ? 'AADHAAR' : 'PAN';
      return (
        <DocumentNumberCard
          key={item.type}
          item={item}
          kind={kind}
          busy={kyc.busyType === kind}
          autoCheck={kind === 'PAN' && Boolean(options?.pan_auto_check)}
          onPickImage={kyc.pickImage}
          onPickPdf={kyc.pickPdf}
          onSubmit={(value, doc) => kyc.submitDocumentNumber(kind, value, doc)}
        />
      );
    }
    if (isContactField(item.type)) {
      return (
        <ContactNumberCard
          key={item.type}
          item={item}
          field={item.type}
          busy={numbers.busyField === item.type}
          onRequest={numbers.request}
          onConfirm={numbers.confirm}
        />
      );
    }
    if (item.type === 'BANK_ACCOUNT') {
      return (
        <BankAccountCard
          key={item.type}
          item={item}
          busy={kyc.busyType === 'BANK_ACCOUNT'}
          onSubmit={kyc.submitBank}
          onRefresh={kyc.refreshBank}
        />
      );
    }
    return <EmailCard key={item.type} item={item} />;
  };

  return (
    <StackScreen
      header
      title={t(selected ? VERIFICATION_LABEL_KEYS[selected.type] : 'verification.title')}
      testID="verification-screen"
    >
      {/* The address and bank forms pin their submit under the scroll. */}
      <ScreenFooterProvider>
        <RefreshScrollView
          flex={1}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 16,
            paddingHorizontal: spacing.screen,
            gap: 16,
            paddingBottom: 40,
          }}
        >
          {selected ? (
            <CardOpenContext.Provider value>{renderCard(selected)}</CardOpenContext.Provider>
          ) : (
            <VerificationRows
              items={items}
              onSelect={(type) => navigation.push('Verification', { check: type })}
            />
          )}
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}
