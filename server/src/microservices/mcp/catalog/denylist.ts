import { APP_PERSON_ONLY, PAYMENT_SHEET_REASON } from './connector-shared';
import { wordsOf } from './naming';

/**
 * Fields no MCP tool is ever built for, in a module that is otherwise exposed.
 * (Whole modules — sign-in, OTP, captcha, secrets — are kept out in
 * categories.ts.) Each one is something a PERSON must do, or something whose
 * answer must never land in an AI provider's context window.
 */

/** Named one by one, each with its reason. */
const DENIED_FIELDS: ReadonlyMap<string, string> = new Map([
  ['strategicExport', 'served by strategic_export_report as a private link that saves the file for 10 minutes'],
  ['strategicNearbyExport', 'served by strategic_export_mapping as a private link that saves the file for 10 minutes'],
  ['waMessageMedia', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  ['waSaveConfig', 'takes the WhatsApp gateway key: the server mints and keeps it by itself'],
  ['waGenerateApiKey', 'takes the WhatsApp gateway master key: the server mints and keeps its key by itself'],
  // OpenWA: one generic field per mode runs a registry capability; each capability is its own openwa_* tool
  // (tools/openwa), with its own schema, risk and confirmation, so no tool takes an operation by name.
  ['openwaRead', 'served by one openwa_* tool per READ capability, each with its own schema'],
  ['openwaWrite', 'served by one openwa_* tool per WRITE or DESTRUCTIVE capability, each with its own schema and confirmation'],
  ['openwaCoverage', 'served by openwa_capabilities, openwa_coverage, openwa_gaps and openwa_unsupported, a page at a time'],
  // The MCP console's Coverage page. Agents read the same report with mcp_audit_tools, whose
  // answer is sized for a chat (this one lists every module, exemption and undescribed tool).
  ['mcpCoverage', 'served by mcp_audit_tools, which reports the same coverage'],
  // MCP coverage audit (2026-12-11): operations an AI could only run by holding a credential. The
  // activity log redacts such arguments, but the value would still pass through the AI's chat.
  // (saveAisensyNumber stays a tool: its resolver refuses the keys over MCP.)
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
  // A mutation: making the label can book it at ShipRocket and saves its link, so no read-only download runs it.
  ['giftCardOrderLabelFile', 'returns a shipping label PDF as base64 — a console download'],
  // Campaigns. The apps report what a member saw and tapped, and an agent calling
  // it would make the figures up; a campaign's people are read a page at a time.
  ['recordAppCampaignEvent', 'reported by the app as a member sees or taps a campaign'],
  // A website's own two calls. An agent sees no page and is nobody's visitor, so
  // its figures and its leads would be made up.
  ['recordWebsiteExperienceEvents', 'reported by a website as a visitor sees a campaign or an occasion'],
  // The apps' own analytics calls. An agent is nobody's app and taps nothing: its events would be made up.
  ['recordAppEvents', 'reported by the apps as a person uses them'],
  ['recordAppEvent', 'reported by the apps as a person uses them'],
  ['recordActivePing', 'reported by the apps as a person uses them'],
  // The Learning player's beat while a video plays. An agent watches nothing, and these figures judge staff learning.
  ['reportLearningHeartbeat', 'reported by the Learning player as a person watches; an agent watches nothing, so its time would be made up'],
  // The pet store and table ordering: the page that opened Razorpay's sheet hands back
  // the signature the payer's own browser received. An agent never holds one, so a call
  // would only probe signatures. Staff may still place an order (risk.ts asks for a yes).
  ['storeVerifyPayment', 'paying happens in the store’s own payment sheet'],
  ['verifyVenueFoodOrderPayment', 'paying happens in the table’s own payment sheet'],
  ['storeRecordView', 'reported by the store as a shopper opens a product'],
  // A venue's kitchen, counter and floor screens: each signs in with its own role's password
  // and then reads and moves orders on a session only that screen holds.
  ['signInVenueKitchen', 'only the person at the screen signs it in'],
  ['venueKitchenScreen', 'part of a screen’s sign-in page'],
  ['venueKitchenBoard', 'read by a signed-in screen with its own session'],
  ['liveDashboardLinkInfo', 'read by a screen opening a dashboard share link; the token is its key'],
  ['unlockLiveDashboard', 'the person at the screen types a share link’s password'],
  ['sharedLiveUsersDashboard', 'read by a screen through a share link; liveUsersDashboard is the tool'],
  ['moveVenueKitchenOrder', 'moved by a signed-in screen with its own session'],
  // Venue Smart: pairing a phone is done by the people holding the two phones; who a device is
  // and whether it stays signed in is the owner's call; a paired device and a guest's table QR
  // report only what they themselves saw, on their own session or sticker.
  ['createVenuePairingCode', 'a pairing code is for the person at that computer'],
  ['previewVenuePairing', 'a pairing code is for the person at that computer'],
  ['acceptVenuePairing', 'a pairing code is for the person at that computer'],
  ['declineVenuePairing', 'a pairing code is for the person at that computer'],
  ['setVenueDeviceRole', 'who may do what is decided by a person'],
  ['revokeVenueDevice', 'who may do what is decided by a person'],
  ['heartbeatVenueDevice', 'reported by a venue’s paired device on its own session'],
  ['claimVenueCameraCounter', 'reported by a venue’s paired device on its own session'],
  ['releaseVenueCameraCounter', 'reported by a venue’s paired device on its own session'],
  ['recordVenueFootfall', 'reported by a venue’s paired device on its own session'],
  // Venue reputation: the review page counts its own scans and button presses; feedback is the
  // guest's own words; Google is connected, and a reply approved, by the venue's own people.
  ['venueReviewLanding', 'counted by the review page as a guest scans a review QR or presses its buttons'],
  ['recordVenueReviewClick', 'counted by the review page as a guest scans a review QR or presses its buttons'],
  ['submitVenueFeedback', 'feedback is given by the guest themselves, about their own visit'],
  ['venueGoogleConnectUrl', 'the venue owner connects Google in their own browser'],
  ['approveVenueReviewReply', 'a reply goes on Google only when the venue approves it in Venue Studio'],
  ['reportVenueStreamGap', 'reported by a venue’s paired device on its own session'],
  ['reportVenueTableOccupancy', 'reported by a venue’s paired device on its own session'],
  ['venueTableByQr', 'sent by a guest’s phone from a table’s QR sticker'],
  ['callVenueStaff', 'sent by a guest’s phone from a table’s QR sticker'],
  // Venue Smart POS: the counter's bills, money, shifts and refunds are run by the people at the
  // register (a manager's PIN approves on the server); staff PINs and a till's settings are a
  // person's; a ticket moves on its screen. Reads, reports and the staff list stay tools.
  ['openVenueShift', 'run at the venue’s counter by the person taking the money'],
  ['closeVenueShift', 'run at the venue’s counter by the person taking the money'],
  ['createVenuePosOrder', 'run at the venue’s counter by the person taking the money'],
  ['updateVenuePosOrderLines', 'run at the venue’s counter by the person taking the money'],
  ['holdVenuePosOrder', 'run at the venue’s counter by the person taking the money'],
  ['resumeVenuePosOrder', 'run at the venue’s counter by the person taking the money'],
  ['moveVenuePosOrderTable', 'run at the venue’s counter by the person taking the money'],
  ['mergeVenuePosOrders', 'run at the venue’s counter by the person taking the money'],
  ['applyVenuePosDiscount', 'run at the venue’s counter by the person taking the money'],
  ['voidVenuePosOrder', 'run at the venue’s counter by the person taking the money'],
  ['sendVenuePosKot', 'run at the venue’s counter by the person taking the money'],
  ['reprintVenuePosKot', 'run at the venue’s counter by the person taking the money'],
  ['startVenuePosUpiPayment', 'run at the venue’s counter by the person taking the money'],
  ['checkVenuePosUpiPayment', 'run at the venue’s counter by the person taking the money'],
  ['recordVenuePosCashPayment', 'run at the venue’s counter by the person taking the money'],
  ['recordVenuePosCardPayment', 'run at the venue’s counter by the person taking the money'],
  ['requestVenuePosRefund', 'run at the venue’s counter by the person taking the money'],
  ['approveVenuePosRefund', 'run at the venue’s counter by the person taking the money'],
  ['rejectVenuePosRefund', 'run at the venue’s counter by the person taking the money'],
  ['setVenueStaffPin', 'passwords are set by the person'],
  // Venue plans: the owner pays in Razorpay's own sheet, and only a person who has seen the money says it came.
  ['startVenuePlanPurchase', PAYMENT_SHEET_REASON],
  ['confirmVenuePlanPurchase', PAYMENT_SHEET_REASON],
  ['recordVenuePlanPayment', 'a person who has seen the money records it, in the Venues console'],
  ['saveVenueRegister', 'who may do what is decided by a person'],
  ['setVenueKotStatus', 'moved by a signed-in screen with its own session'],
  ['syncVenuePosOfflineSales', 'reported by a venue’s paired device on its own session'],
  ['clickstreamClientConfig', 'what an app collects, asked by the app itself; clickstream_get_effective_config is the preview'],
  ['submitWebsiteCampaignLead', 'sent by a visitor who fills in a form on a website'],
  // The Contact for purchase form on duncit.com/solutions/plans; staff work the requests
  // with the venues_* plan request tools.
  ['submitVenuePlanRequest', 'sent by a visitor who fills in a form on a website'],
  // Spends the code the visitor's own mailbox received; staff work the meeting
  // it books with the onboarding_* meeting tools.
  ['bookEarnMeeting', 'sent by a visitor who books a meeting on the Earn with Duncit website'],
  ['earnMeetingContactCheck', 'asked by the Earn with Duncit website as a visitor types; staff read a person’s meetings with the onboarding_* tools'],
  // A duncit.com survey visitor's own steps, held by the response's secret token;
  // staff read surveys, responses and insights with the onboarding_* survey tools.
  ['publicExternalSurvey', 'read by the duncit.com survey page; agents read externalSurvey'],
  ['recordExternalSurveyView', 'counted by the duncit.com survey page as a visitor opens it'],
  ['recordJobPostView', 'counted by the duncit.com job page as a visitor opens it'],
  ['startExternalSurvey', 'sent by a visitor who starts a survey on duncit.com'],
  ['saveExternalSurveyProgress', 'sent by a visitor’s browser as they answer a survey on duncit.com'],
  ['submitExternalSurvey', 'sent by a visitor who finishes a survey on duncit.com'],
  ['resendExternalSurveyCode', 'asked by a survey visitor for a new code to their own mailbox'],
  ['verifyExternalSurveyEmail', 'spends the code the survey visitor’s own mailbox received'],
  ['campaignRecipientsCsv', 'returns everybody of a campaign with their addresses at once — a console download'],
  ['rotateWhisperKey', 'replaces a credential: only a person does that, in Speech Intelligence › Settings'],
  // A partner's Onboarding API key is shown once to the person who mints it; it must never land in an AI's context.
  ['createOnboardingApiClient', 'returns a new API key once: a person creates it in Onboarding › Settings › APIs & Integrations'],
  ['rotateOnboardingApiKey', 'returns a new API key once: a person rotates it in Onboarding › Settings › APIs & Integrations'],
  ['createRecordingUpload', 'a browser upload of the Studio; an AI client sends files with uploads_upload_file'],
  ['staffCallIceServers', 'returns TURN relay credentials'],
  // In-app CRM calling: the token signs a browser in to the carrier and can place calls
  // billed to Duncit; the status is what that browser or app says about itself.
  ['crmVoipToken', 'returns a carrier calling token that can place billed calls'],
  ['reportCrmVoipStatus', 'reported by the CRM web or app about its own calling sign-in'],
  ['downloadIosSigningFile', 'returns an iOS signing certificate'],
  // What the iOS build workflows sign and upload with: the .p12 with its
  // password and the App Store Connect key. CI fetches them; nobody else may.
  ['iosSigningBundle', 'returns the iOS signing key and the App Store Connect key; CI only'],
  ['crmIosSigningBundle', 'returns the iOS signing key and the App Store Connect key; CI only'],
  ['appIosSigningBundle', 'returns the iOS signing key and the App Store Connect key; CI only'],
  // The iOS workflows' profile for the countdown widget; asking also registers its App ID at Apple.
  ['iosWidgetSigning', 'called by CI, not a person: signs the countdown widget of an iOS build'],
  // The iPhone a push started a countdown card on, proving it with the ticket inside that card.
  ['registerLiveActivity', 'reported by an iPhone about the countdown card it was sent'],
  // App builds: a build row is what a runner produced, and its artifact is what a
  // release sends. An agent that could write either could pass any file off as
  // a checked build of an application.
  ['reportAppBuild', 'called by CI, not a person: a build row records what a runner produced'],
  ['appBuildUploadAuth', 'called by CI, not a person: returns a one-shot upload ticket for a build artifact'],
  // "I opened the store's console and it is private" is a person's own word, and
  // what lets Duncit CRM out. An agent saving the setup must never also vouch for it.
  ['confirmMobileDistribution', 'only a person who checked the store console confirms that Duncit CRM is private'],
  // Content rating, data safety and the Advertising ID answer are legal declarations the Play
  // Console takes from a person; Play has no API to read them, so this is only the person's word.
  ['recordStoreDeclaration', 'only a person who made the declaration in the Play Console records it'],
  ['requestDbBackupDownload', 'returns a link to a full database archive'],
  ['requestPostgresBackupDownload', 'returns a link to a full database archive'],
  ['startE2eRun', 'hands the E2E workflow its test credentials; CI only'],
  // The unit-test reporter's writes: a CI run records what it ran, not a person.
  ['claimUnitTestRun', 'called by CI, not a person'],
  ['reportUnitTestWorkspaces', 'called by CI, not a person'],
  ['reportUnitTestFiles', 'called by CI, not a person'],
  ['reportUnitTestCases', 'called by CI, not a person'],
  ['finishUnitTestRun', 'called by CI, not a person'],
  ['attachStaffCallRecording', 'called by the call recorder, not a person'],
  // The Duncit CRM app reports calls its phone actually made, and keeps its
  // offline caller ID copy. An agent can neither have made a phone call nor
  // needs every lead's number in its context window — crmPhoneLookup answers
  // one number at a time.
  ['logCrmDeviceCall', 'reported by the Duncit CRM app for a call its phone made'],
  ['attachCrmDeviceCallRecording', 'uploaded by the Duncit CRM app from its phone'],
  ['crmPhoneDirectory', 'returns every lead phone number at once, for the offline caller ID of the app'],
  // The AI portal reports these as people use a prompt; an agent calling it
  // would only inflate that prompt's analytics.
  ['recordAiPromptEvent', 'reported by the AI portal as people use a prompt'],
  // The MCP console's own decisions. An AI must never approve its own
  // connection, revoke one, or loosen the settings that constrain it.
  ['mcpAuthorizationRequest', 'part of the consent screen'],
  ['approveMcpAuthorization', 'only the person may approve a connection'],
  ['denyMcpAuthorization', 'only the person may deny a connection'],
  ['revokeMcpConnection', 'only the person may revoke a connection'],
  ['updateMcpSettings', 'MCP safety settings are changed in the console'],
  // Retired and always refused: a typed reference must never again mark a
  // rental refund paid. Refunds go out through Razorpay (sendRentalRefund).
  ['markRentalRefunded', 'retired: rental refunds are sent through Razorpay, never marked paid by hand'],
  // Retired and always refused: staff set a host's switches (setHostPricingInclusion).
  ['setMyVenuePricingInclusion', "retired: a host's venue-offer pricing is set by Duncit staff"],
  // Every payee's whole PAN. Finance downloads it in the console; taxDeductionReport masks it.
  ['taxDeductionReportFile', "returns payees' whole PANs: Finance downloads the file in the console"],
  // A person's full bank account number and PAN. HR reads them in the console,
  // where every reveal is written to the worker history; never into a chat.
  ['hrEmployeeBankDetails', 'returns a full bank account number and PAN'],
  // An employee's requested salary account in full, with a signed link to the
  // private cheque or passbook they uploaded. HR checks it in the console only.
  ['hrBankChangeRequest', 'returns a full bank account number and a signed link to a private bank document'],
  // uploads_upload_file sends this one itself, so a second tool for the same thing would only confuse.
  ['uploadFileContent', 'called by uploads_upload_file'],
  // A signed link to a private upload: a person opens it in the Uploads console.
  ['uploadedFileAccessLink', 'returns a signed link to a private file'],
  // A signed link to a buyer's private bank screenshot or statement.
  ['failedPaymentEvidenceLink', 'returns a signed link to private payment evidence'],
  // Security Verification. The screen's own operations belong to the person who
  // is signing in; the opened record carries a person's address and GPS
  // coordinates, which never land in an AI provider's context window; and
  // approving an alternative verification is a human reviewer's decision.
  ['portalSecurityChallenge', 'part of the sign-in screen'],
  ['portalSecurityException', 'part of the sign-in screen'],
  ['submitPortalSecurityVerification', 'only the person signing in completes the screen'],
  ['requestPortalSecurityException', 'only the person signing in asks for an alternative'],
  ['portalSecurityLog', "returns a person's IP address and GPS coordinates"],
  ['decidePortalSecurityException', 'approving an alternative verification is a human reviewer decision'],
  // A change an AI proposed (Duncit Intel, Ask Duncit) waits for a person. An
  // agent deciding it would approve its own request.
  ['intelDecideApproval', 'approving a change Duncit Intel proposed is a human decision'],
  ['decideWorkflowApproval', 'approving what a workflow asks is a human decision'],
  // What gives a run more freedom: an agent doing it would loosen what holds it back.
  ['trustWorkflowStep', 'only a person lets a workflow step change data without asking'],
  ['updateWorkflowSafety', 'workflow safety settings are changed in the console'],
  ['decideAskDuncitAction', 'approving a change Ask Duncit proposed is a human decision'],
  // The statement's rows are myWalletStatement; this is the file a person saves.
  ['myWalletStatementFile', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  ['myPayoutStatementFile', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  ['commissionInvoiceFile', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  // Reel Studio's browser tab keeps the record of an export it is rendering in
  // these four steps. An agent renders nothing in a browser, so it could only
  // write a record of a render that never happened; it exports with
  // requestReelExport (a cloud render) and reads the result with reelExport.
  ['startReelExport', 'reported by the Reel Studio tab that renders the export; agents use requestReelExport'],
  ['prepareReelExportUpload', 'reported by the Reel Studio tab that renders the export; agents use requestReelExport'],
  ['completeReelExport', 'reported by the Reel Studio tab that renders the export; agents use requestReelExport'],
  ['failReelExport', 'reported by the Reel Studio tab that renders the export; agents use requestReelExport'],
  // App Web Simulator. The picture is sent by simulator_screenshot as an image;
  // approving what an AI asked for, and saying a recording shows nothing private,
  // are a person's decisions.
  ['simulatorScreenshot', 'simulator_screenshot sends the picture itself'],
  ['reviewSimulatorPublication', 'approving a video is a human decision'],
  ['reviewSimulatorRecording', 'a privacy review is a human decision'],
  ['saveSimulatorAccess', 'who may do what is decided by a person'],
  ['removeSimulatorAccess', 'who may do what is decided by a person'],
  ['setSimulatorEmergencyStop', 'the emergency stop is a person’s switch'],
  ['simulatorLogsCsv', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  // A pairing code is typed into the bridge by the person whose computer it is.
  ['startVideoGenPairing', 'a pairing code is for the person at that computer'],
  // A watch page's own calls: an agent watches nothing, and its "views" would be made up.
  ['watchVideo', 'read by a public watch page; agents read videoGenShares'],
  ['startWatchVideo', 'reported by a watch page when somebody presses play'],
  ['recordWatchVideo', 'reported by a watch page as somebody watches'],
  // Signed Meta CDN links an AI client cannot open. The media tools read this
  // and send the pictures themselves (marketing_get_social_post_media, _batch,
  // marketing_get_social_video_frames).
  ['socialPostsMedia', 'returns short-lived CDN links; the social media tools send the pictures themselves'],
]);

/** Any field whose name carries one of these words is refused. */
const DENIED_WORDS: ReadonlyMap<string, string> = new Map([
  ['password', 'passwords are set by the person'],
  ['otp', 'one-time codes are for the person to receive'],
  ['token', 'tokens are credentials'],
  ['tokens', 'tokens are credentials'],
  ['login', 'signing in is for the person'],
  ['logout', 'signing out is for the person'],
  ['signup', 'signing up is for the person'],
  ['seed', 'seeding is a deploy step'],
  ['impersonate', 'acting as someone else is not delegated'],
  ['secret', 'secrets never leave the server'],
  ['credential', 'credentials never leave the server'],
  ['credentials', 'credentials never leave the server'],
  // A whole file never comes back in the chat: uploads_download_file hands over a link.
  ['base64', 'served by uploads_download_file as a private link that saves the file for 10 minutes'],
  // A printed gift card's passcode IS its coins: reading one belongs to a person
  // in the Loyalty console, where every read is written to the card's history.
  ['passcode', 'a gift card passcode is the value of the card'],
  ['passcodes', 'a gift card passcode is the value of the card'],
]);

const DENIED_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  ['two', 'factor', 'two-factor setup is for the person'],
  ['sign', 'out', 'signing out is for the person'],
];

/** Why a field is never exposed, or null when it may be. */
export function deniedReason(fieldName: string): string | null {
  const named = DENIED_FIELDS.get(fieldName);
  if (named) return named;
  // A checkout the member app keeps for the person: no connector gets it.
  if (APP_PERSON_ONLY.get(`MUTATION:${fieldName}`) === PAYMENT_SHEET_REASON) return PAYMENT_SHEET_REASON;
  const words = wordsOf(fieldName);
  for (const word of words) {
    const reason = DENIED_WORDS.get(word);
    if (reason) return reason;
  }
  for (const [first, second, reason] of DENIED_PAIRS) {
    if (words.some((word, index) => word === first && words[index + 1] === second)) return reason;
  }
  return null;
}
