import { deniedReason } from '../../catalog/denylist';

describe('deniedReason — fields named one by one', () => {
  it.each([
    ['staffCallIceServers', 'returns TURN relay credentials'],
    ['downloadIosSigningFile', 'returns an iOS signing certificate'],
    ['iosSigningBundle', 'returns the iOS signing key and the App Store Connect key; CI only'],
    ['crmIosSigningBundle', 'returns the iOS signing key and the App Store Connect key; CI only'],
    ['iosWidgetSigning', 'called by CI, not a person: signs the countdown widget of an iOS build'],
    ['registerLiveActivity', 'reported by an iPhone about the countdown card it was sent'],
    ['requestDbBackupDownload', 'returns a link to a full database archive'],
    ['requestPostgresBackupDownload', 'returns a link to a full database archive'],
    ['startE2eRun', 'hands the E2E workflow its test credentials; CI only'],
    ['attachStaffCallRecording', 'called by the call recorder, not a person'],
    ['recordAiPromptEvent', 'reported by the AI portal as people use a prompt'],
  ])('refuses %s with its own reason', (field, reason) => {
    expect(deniedReason(field)).toBe(reason);
  });

  it.each(['recordAppEvents', 'recordAppEvent', 'recordActivePing'])('keeps the apps’ own analytics call %s away from an agent, which taps nothing', (field) => {
    expect(deniedReason(field)).toBe('reported by the apps as a person uses them');
  });

  it('keeps the payment signature check of the store and of table ordering with the payer’s own page', () => {
    expect(deniedReason('storeVerifyPayment')).toBe('paying happens in the store’s own payment sheet');
    expect(deniedReason('verifyVenueFoodOrderPayment')).toBe('paying happens in the table’s own payment sheet');
    // Placing the order stays a tool (risk.ts asks for a yes); staff read and act on orders as before.
    expect(deniedReason('storePlaceOrder')).toBeNull();
    expect(deniedReason('placeVenueFoodOrder')).toBeNull();
    expect(deniedReason('storeAdminCancelOrder')).toBeNull();
  });

  it('keeps the store’s own product-view count away from an agent, which opens no page', () => {
    expect(deniedReason('storeRecordView')).toBe('reported by the store as a shopper opens a product');
    expect(deniedReason('storeAdminProductsTable')).toBeNull();
  });

  it('lets a venue owner read the screen logins and keeps every screen’s own call and every password change out', () => {
    expect(deniedReason('venueKitchenLogins')).toBeNull();
    expect(deniedReason('setVenueKitchenLogin')).toBe('signing in is for the person');
    expect(deniedReason('removeVenueKitchenLogin')).toBe('signing in is for the person');
    expect(deniedReason('signInVenueKitchen')).toBe('only the person at the screen signs it in');
    expect(deniedReason('venueKitchenScreen')).toBe('part of a screen’s sign-in page');
    expect(deniedReason('venueKitchenBoard')).toBe('read by a signed-in screen with its own session');
    expect(deniedReason('moveVenueKitchenOrder')).toBe('moved by a signed-in screen with its own session');
  });

  it('keeps the duncit.com plan request form with its visitor and lets the venues team work the requests', () => {
    expect(deniedReason('submitVenuePlanRequest')).toBe('sent by a visitor who fills in a form on a website');
    expect(deniedReason('venuePlanRequestsTable')).toBeNull();
    expect(deniedReason('venuePlanRequestSummary')).toBeNull();
    expect(deniedReason('setVenuePlanRequestStatus')).toBeNull();
  });

  it('refuses the store’s cash-on-delivery phone codes by their word', () => {
    expect(deniedReason('storeRequestCodOtp')).toBe('one-time codes are for the person to receive');
    expect(deniedReason('storeVerifyCodOtp')).toBe('one-time codes are for the person to receive');
  });

  it('keeps the app’s own clickstream config request out and points at the preview tool', () => {
    expect(deniedReason('clickstreamClientConfig')).toMatch(/clickstream_get_effective_config is the preview$/);
    expect(deniedReason('getClickstreamEffectiveConfig')).toBeNull();
  });

  it.each(['mcpAuthorizationRequest','approveMcpAuthorization', 'denyMcpAuthorization', 'revokeMcpConnection', 'updateMcpSettings'])(
    'keeps the MCP console decision %s away from the AI it constrains',
    (field) => {
      expect(deniedReason(field)).toEqual(expect.any(String));
    }
  );

  it.each([
    'portalSecurityChallenge',
    'portalSecurityException',
    'submitPortalSecurityVerification',
    'requestPortalSecurityException',
    'portalSecurityLog',
    'decidePortalSecurityException',
  ])('keeps the Security Verification operation %s person-only: it carries an address, a position, a token or an approval', (field) => {
    expect(deniedReason(field)).toEqual(expect.any(String));
  });

  it.each(['intelDecideApproval', 'decideAskDuncitAction'])('keeps %s with a person: an AI must not approve what an AI proposed', (field) => {
    expect(deniedReason(field)).toMatch(/human decision$/);
  });

  it('keeps the wallet statement file out (uploads_download_file hands it over as a link), and leaves its rows readable', () => {
    expect(deniedReason('myWalletStatementFile')).toBe('served by uploads_download_file as a private link that saves the file for 10 minutes');
    expect(deniedReason('myWalletStatement')).toBeNull();
  });

  it('leaves the two masked login-verification tables to the people allowed to read them', () => {
    expect(deniedReason('portalSecurityLogsTable')).toBeNull();
    expect(deniedReason('portalSecurityExceptionsTable')).toBeNull();
  });

  it.each([
    'createRazorpayOrder',
    'createRazorpayGiftCardOrder',
    'createRazorpayProductOrder',
    'verifyRazorpayPayment',
    'dummyCheckout',
    'dummyGiftCardCheckout',
    'dummyProductCheckout',
    'reportPaymentFailure',
  ])('keeps the member checkout %s off every connector, staff ones included', (field) => {
    expect(deniedReason(field)).toBe('paying happens in the app’s own payment sheet');
  });

  it('leaves the other person-only app operations to their own rules, and payment reads exposed', () => {
    expect(deniedReason('redeemGiftCard')).toBeNull();
    expect(deniedReason('submitAccountDeletionRequest')).toBeNull();
    expect(deniedReason('paymentsTable')).toBeNull();
  });

  it('matches a named field exactly, not by prefix or case', () => {
    expect(deniedReason('staffCallIceServersCount')).toBeNull();
    expect(deniedReason('StaffCallIceServers')).toBeNull();
  });
});

describe('deniedReason — word rules', () => {
  it.each([
    ['resetUserPassword', 'passwords are set by the person'],
    ['verifyOtp', 'one-time codes are for the person to receive'],
    ['createApiToken', 'tokens are credentials'],
    ['listPushTokens', 'tokens are credentials'],
    ['login', 'signing in is for the person'],
    ['adminLogout', 'signing out is for the person'],
    ['signupWithEmail', 'signing up is for the person'],
    ['seedDemoPods', 'seeding is a deploy step'],
    ['impersonateUser', 'acting as someone else is not delegated'],
    ['rotateWebhookSecret', 'secrets never leave the server'],
    ['saveSmtpCredentials', 'credentials never leave the server'],
    ['uploadBase64Image', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  ])('refuses %s (%s)', (field, reason) => {
    expect(deniedReason(field)).toBe(reason);
  });

  it('matches whole words, so a field that merely contains the letters stays exposed', () => {
    expect(deniedReason('podSeedlingIdeas')).toBeNull();
    expect(deniedReason('secretaryContacts')).toBeNull();
    expect(deniedReason('loginActivityTable')).not.toBeNull(); // "login" IS a word here
    expect(deniedReason('blogInsights')).toBeNull();
  });
});

describe('deniedReason — word pairs', () => {
  it('refuses two-factor setup only when "two" is directly followed by "factor"', () => {
    expect(deniedReason('enableTwoFactor')).toBe('two-factor setup is for the person');
    expect(deniedReason('twoFactorStatus')).toBe('two-factor setup is for the person');
    expect(deniedReason('factorTwoScores')).toBeNull();
    expect(deniedReason('twoPodFactor')).toBeNull();
  });

  it('refuses signing out written as two words', () => {
    expect(deniedReason('signOutEverywhere')).toBe('signing out is for the person');
    expect(deniedReason('signOffSheet')).toBeNull();
  });
});

describe('deniedReason — the everyday API stays exposed', () => {
  it.each(['createPod', 'podsTable', 'clubsTable', 'venueSlots', 'joinFreePod', 'approvePaymentRelease', 'deletePod', 'mcpUsageSummary'])(
    '%s is allowed',
    (field) => {
      expect(deniedReason(field)).toBeNull();
    }
  );
});

describe('deniedReason — operations an AI could only run by holding a credential (MCP coverage audit)', () => {
  it.each([
    ['deleteVenue', "asks for the person's own password to approve a delete: only that person types it, in the console"],
    ['deleteHost', "asks for the person's own password to approve a delete: only that person types it, in the console"],
    ['deleteEcommBrand', "asks for the person's own password to approve a delete: only that person types it, in the console"],
    ['deleteClubAdminProfile', "asks for the person's own password to approve a delete: only that person types it, in the console"],
    ['confirmEmailChange', 'one-time codes are for the person to receive'],
    ['confirmContactPhoneChange', 'one-time codes are for the person to receive'],
    ['redeemPhysicalGiftCard', 'a gift card passcode is the value of the card'],
    ['connectBrandRazorpay', "takes a payment, courier or messaging account's secret: a person enters it in the console"],
    ['connectBrandShiprocket', "takes a payment, courier or messaging account's secret: a person enters it in the console"],
    ['savePartnerIntegration', "takes a payment, courier or messaging account's secret: a person enters it in the console"],
    ['createCommsProvider', "takes a payment, courier or messaging account's secret: a person enters it in the console"],
    ['updateCommsProvider', "takes a payment, courier or messaging account's secret: a person enters it in the console"],
    ['updateE2eRunSettings', "takes the E2E test account's password: a person enters it in the Tests console"],
  ])('keeps %s out: %s', (field, reason) => {
    expect(deniedReason(field)).toBe(reason);
  });

  it.each(['usersTable', 'commsProviders', 'aisensyNumbers', 'e2eRunSettings', 'physicalGiftCardsTable', 'foodTaxDefaults', 'storeSettings'])(
    'still lets an agent read %s, which carries no credential',
    (field) => {
      expect(deniedReason(field)).toBeNull();
    }
  );

  it('keeps the tools whose credential the server refuses over MCP, or that are decided elsewhere', () => {
    // saveAisensyNumber refuses its keys over MCP in the resolver; a first password and leaving Duncit keep their own rules.
    for (const field of ['saveAisensyNumber', 'createUser', 'supportCreateUser', 'submitAccountDeletionRequest']) expect(deniedReason(field)).toBeNull();
  });
});
