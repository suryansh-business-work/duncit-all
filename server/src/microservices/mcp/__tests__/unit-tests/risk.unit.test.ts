import { needsConfirmation, reachesOutside, riskOf } from '../../catalog/risk';

describe('riskOf', () => {
  it('rates every query READ, whatever it is called', () => {
    expect(riskOf('QUERY', 'podsTable')).toBe('READ');
    expect(riskOf('QUERY', 'deletedPods')).toBe('READ');
    expect(riskOf('QUERY', 'cancelledPodsReport')).toBe('READ');
  });

  it.each(['deletePod', 'adminCancelPod', 'revokeMcpConnection', 'refundPayment', 'refundPaymentToSource', 'archiveClub', 'unassignHost', 'restorePodVersion', 'withdrawOffer', 'banUser'])(
    'rates the mutation %s DESTRUCTIVE',
    (field) => {
      expect(riskOf('MUTATION', field)).toBe('DESTRUCTIVE');
    }
  );

  it.each(['createPod', 'updatePod', 'joinFreePod', 'approvePaymentRelease', 'sendCampaign', 'unblockUser'])('rates the mutation %s WRITE', (field) => {
    expect(riskOf('MUTATION', field)).toBe('WRITE');
  });

  it('matches whole words only, so a word inside another word is not destructive', () => {
    // "dropdown" contains "drop", "blocked" is not "block", "Cancellation" is not "cancel".
    expect(riskOf('MUTATION', 'saveDropdownOptions')).toBe('WRITE');
    expect(riskOf('MUTATION', 'updateCancellationPolicy')).toBe('WRITE');
  });
});

describe('the Meeting Notetaker', () => {
  it('asks first before notes or settings can reach people outside Duncit, and says it reaches outside when it sends', () => {
    for (const name of ['reviewNotetakerNotes', 'retryNotetakerDelivery', 'updateNotetakerSettings']) expect(needsConfirmation('MUTATION', name)).toBe(true);
    expect(reachesOutside('MUTATION', 'reviewNotetakerNotes')).toBe(true);
    expect(reachesOutside('MUTATION', 'retryNotetakerDelivery')).toBe(true);
    expect(reachesOutside('MUTATION', 'updateNotetakerSettings')).toBe(false);
    expect(needsConfirmation('MUTATION', 'cancelNotetakerDelivery')).toBe(true);
    expect(needsConfirmation('QUERY', 'notetakerDeliveries')).toBe(false);
  });
});

describe('needsConfirmation', () => {
  it('requires confirmation for every destructive mutation', () => {
    expect(needsConfirmation('MUTATION', 'deletePod')).toBe(true);
    expect(needsConfirmation('MUTATION', 'adminCancelPod')).toBe(true);
    // Sending a refund back to its Razorpay source moves money: an AI client must be told to ask first.
    expect(needsConfirmation('MUTATION', 'refundPaymentToSource')).toBe(true);
    expect(reachesOutside('MUTATION', 'refundPaymentToSource')).toBe(true);
  });

  it('requires confirmation for consequential writes: approvals, money and handed-over powers', () => {
    expect(needsConfirmation('MUTATION', 'approvePaymentRelease')).toBe(true);
    expect(needsConfirmation('MUTATION', 'payoutHost')).toBe(true);
    expect(needsConfirmation('MUTATION', 'grantPortalAccess')).toBe(true);
    expect(needsConfirmation('MUTATION', 'creditCoins')).toBe(true);
  });

  it('asks a person before their paid booking can be given up', () => {
    expect(needsConfirmation('MUTATION', 'answerPodScheduleChange')).toBe(true);
    expect(needsConfirmation('QUERY', 'myPodScheduleChange')).toBe(false);
  });

  it('requires confirmation before muting, holding or hanging up a live CRM call', () => {
    expect(needsConfirmation('MUTATION', 'controlCrmCall')).toBe(true);
    expect(reachesOutside('MUTATION', 'controlCrmCall')).toBe(true);
  });

  it('asks a person before an order is placed for a shopper, a repeat order is set up or a table orders food', () => {
    for (const field of ['storePlaceOrder', 'storeCreateSubscription', 'placeVenueFoodOrder']) {
      expect([field, needsConfirmation('MUTATION', field)]).toEqual([field, true]);
      expect([field, riskOf('MUTATION', field)]).toEqual([field, 'WRITE']);
    }
    // Filling the cart the order is built from spends nothing, so it needs no yes.
    expect(needsConfirmation('MUTATION', 'storeAddToCart')).toBe(false);
    expect(needsConfirmation('MUTATION', 'storeSetCartQty')).toBe(false);
    // Changing an existing repeat order is not the one that starts charging.
    expect(needsConfirmation('MUTATION', 'storeUpdateSubscription')).toBe(false);
  });

  it('asks a person before WhatsApp messages go out, limits change or many leads change', () => {
    for (const field of ['waSendMessage', 'waCreateBroadcast', 'waSetBroadcastStatus', 'waSaveSafety', 'waAddContactsToLeads', 'waBulkUpdateLeads', 'waStartAiTagging', 'waCancelLinking']) {
      expect([field, needsConfirmation('MUTATION', field)]).toEqual([field, true]);
    }
    // Starting a link changes nothing until a person scans it with the phone.
    expect(needsConfirmation('MUTATION', 'waAddAccount')).toBe(false);
    // Pausing is always safe, and reading is never confirmed.
    expect(needsConfirmation('MUTATION', 'waPauseAllBroadcasts')).toBe(false);
    expect(needsConfirmation('QUERY', 'waPreviewBroadcast')).toBe(false);
    expect(riskOf('MUTATION', 'waDeleteLeadList')).toBe('DESTRUCTIVE');
  });

  it('asks before a live dashboard link is made, and treats taking one down as destructive', () => {
    // A link can open the live member figures to anyone who has it...
    expect(needsConfirmation('MUTATION', 'createLiveDashboardLink')).toBe(true);
    // ...and revoking one blanks every screen using it.
    expect(riskOf('MUTATION', 'revokeLiveDashboardLink')).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', 'revokeLiveDashboardLink')).toBe(true);
    // Reading the board or the list changes nothing.
    expect(riskOf('QUERY', 'liveUsersDashboard')).toBe('READ');
    expect(needsConfirmation('QUERY', 'liveDashboardLinks')).toBe(false);
  });

  it('treats the AI Library prompt tools by what they do to the prompt', () => {
    // Publishing a prompt to anyone with the link needs a person's yes...
    expect(needsConfirmation('MUTATION', 'enableAiPromptPublicShare')).toBe(true);
    // ...as do archiving it, taking the link down and copying an old version back.
    expect(riskOf('MUTATION', 'archiveAiPrompt')).toBe('DESTRUCTIVE');
    expect(riskOf('MUTATION', 'disableAiPromptPublicShare')).toBe('DESTRUCTIVE');
    expect(riskOf('MUTATION', 'restoreAiPromptVersion')).toBe('DESTRUCTIVE');
    // Bringing it back from the archive or scoring it is an ordinary write.
    expect(riskOf('MUTATION', 'unarchiveAiPrompt')).toBe('WRITE');
    expect(needsConfirmation('MUTATION', 'unarchiveAiPrompt')).toBe(false);
    expect(needsConfirmation('MUTATION', 'scoreAiPrompt')).toBe(false);
  });

  it('does not ask for confirmation on an ordinary create or edit', () => {
    expect(needsConfirmation('MUTATION', 'createPod')).toBe(false);
    expect(needsConfirmation('MUTATION', 'sendCampaign')).toBe(false);
  });

  it('never asks for confirmation on a query, even one named like an approval', () => {
    expect(needsConfirmation('QUERY', 'podsTable')).toBe(false);
    expect(needsConfirmation('QUERY', 'approvalsPending')).toBe(false);
    expect(needsConfirmation('QUERY', 'payoutSummary')).toBe(false);
  });
});

describe('the 8084a0c73 review siblings', () => {
  it.each([
    'transitionPodChallenge',
    'publishPodChallengeResult',
    'sendPodChallengeNotice',
    'submitPaymentDeductionClaim',
    'setAllMyMailPreferences',
    'setAllMyWhatsappPreferences',
    'denyRequest',
    'editAdjustment',
    'setHostActive',
  ])('asks a person before %s runs', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it('still lets one message type be switched, and a challenge entry be sent, without asking', () => {
    expect(needsConfirmation('MUTATION', 'setMyMailPreference')).toBe(false);
    expect(needsConfirmation('MUTATION', 'setMyWhatsappPreference')).toBe(false);
    expect(needsConfirmation('MUTATION', 'submitPodChallengeEntry')).toBe(false);
  });
});

describe('commission offers', () => {
  it.each(['setCommissionOfferStatus', 'addCommissionOfferMembers', 'resendCommissionOfferMessages'])(
    '%s messages real people, so it waits for a yes and is flagged as reaching outside',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
      expect(reachesOutside('MUTATION', field)).toBe(true);
    }
  );

  it('lets a draft be saved without asking, and takes a person off only on a yes', () => {
    expect(needsConfirmation('MUTATION', 'createCommissionOffer')).toBe(false);
    expect(reachesOutside('MUTATION', 'createCommissionOffer')).toBe(false);
    expect(needsConfirmation('MUTATION', 'updateCommissionOffer')).toBe(true);
    expect(riskOf('MUTATION', 'removeCommissionOfferMember')).toBe('DESTRUCTIVE');
    expect(riskOf('MUTATION', 'deleteCommissionOffer')).toBe('DESTRUCTIVE');
  });

  it('never flags a read, whatever it is called', () => {
    expect(reachesOutside('QUERY', 'setCommissionOfferStatus')).toBe(false);
    expect(needsConfirmation('QUERY', 'commissionOfferStats')).toBe(false);
  });
});

describe('consequential writes whose names do not say so', () => {
  it.each(['adjustUserCoins', 'requestWithdrawal', 'completePodSettlement', 'reviewEmployeeExpense', 'addHrCompensation'])('%s moves or promises money', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it.each(['updateFinanceSettings', 'setHostDeductions', 'setVenueDeductions', 'setClubAdminCommission', 'setBrandCommission'])(
    '%s changes what every later settlement takes',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
  );

  it('asks before an account is put up for deletion', () => {
    expect(needsConfirmation('MUTATION', 'submitAccountDeletionRequest')).toBe(true);
  });

  it.each(['assignUserRoles', 'addUserRole', 'updateRole'])('%s hands powers to a person', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it.each(['techExec', 'techRestartContainer'])('%s acts on the server itself', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it.each(['createMarketingCampaign', 'sendMarketingCampaign', 'sendWaCampaign', 'sendAisensyCampaign', 'sendLocationLaunchMessage', 'shareScheduledSocialPostNow'])(
    '%s reaches many people at once',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
      expect(reachesOutside('MUTATION', field)).toBe(true);
    }
  );

  it.each([
    'decideMarketingRun',
    'setAskDuncitKillSwitch',
    'setAskDuncitToolAccess',
    'updateAskDuncitControl',
    'updateAskDuncitRolePolicy',
    'updateAskDuncitGuard',
    'updateAskDuncitUserAccess',
    'setAskDuncitUserToolAccess',
    'updateAskDuncitContext',
    'createAskDuncitContextBlock',
    'updateAskDuncitContextBlock',
    'intelSetToolClass',
    'intelUpdateSettings',
  ])('%s changes what an AI may do', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it('asks before any OpenAI model change, and reads the catalogue freely', () => {
    for (const field of ['setOpenAiDefaultModel', 'setOpenAiModelEnabled', 'setOpenAiModelEffort']) {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
    expect(needsConfirmation('QUERY', 'openAiModelCatalog')).toBe(false);
  });
});

describe('Clickstream & Behaviour high-risk configuration', () => {
  it.each([
    'updateClickstreamConfig',
    'toggleClickstreamFeature',
    'manageClickstreamSampling',
    'manageClickstreamExclusions',
    'saveClickstreamRule',
    'importClickstreamConfig',
    'updateClickstreamRetention',
    'manageClickstreamStorageLimits',
    'manageClickstreamScheduler',
    'runClickstreamJob',
    'saveClickstreamAccess',
    'compareClickstreamSession',
  ])('%s waits for a yes', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it('never asks before reading the configuration or the audit log', () => {
    for (const field of ['getClickstreamConfig', 'getClickstreamEffectiveConfig', 'listClickstreamConfigVersions']) {
      expect([field, needsConfirmation('QUERY', field)]).toEqual([field, false]);
    }
  });
});

describe('console writes the keyword rules miss', () => {
  it.each([
    'takeDownReportedContent',
    'sendContentReportMail',
    'denyWarehouseRequest',
    'adjustHealth',
    'setVenueActive',
    'setEcommBrandActive',
    'updateAccountDeletionSettings',
  ])('%s waits for a yes, and is still an ordinary write', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    expect(riskOf('MUTATION', field)).toBe('WRITE');
  });

  it('leaves the reads beside them, and the writes that take nothing away, unconfirmed', () => {
    for (const field of ['contentReportsTable', 'warehouseApprovalRequests', 'userAccountHealth', 'venueHealth', 'accountDeletionSettings']) {
      expect([field, needsConfirmation('QUERY', field)]).toEqual([field, false]);
    }
    for (const field of ['updateContentReportStatus', 'markReportedContentOk', 'setVenueHostRequestLimit']) {
      expect([field, needsConfirmation('MUTATION', field)]).toEqual([field, false]);
    }
  });

  it('asks before the rhythm of every nearby list is changed, and not to make or refresh one', () => {
    expect(needsConfirmation('MUTATION', 'updateStrategicNearbySettings')).toBe(true);
    for (const field of ['findStrategicNearby', 'refreshStrategicNearby', 'saveStrategicNearbyShortlist']) expect(needsConfirmation('MUTATION', field)).toBe(false);
  });
});

describe('reachesOutside', () => {
  it('flags mutations that message people or move money outside Duncit', () => {
    expect(reachesOutside('MUTATION', 'sendCampaign')).toBe(true);
    expect(reachesOutside('MUTATION', 'notifyHosts')).toBe(true);
    expect(reachesOutside('MUTATION', 'refundPayment')).toBe(true);
    expect(reachesOutside('MUTATION', 'triggerE2eRun')).toBe(true);
  });

  it.each(['resolveStrategicLocation', 'startStrategicResearch', 'refreshStrategicResearch', 'retryStrategicResearch', 'scheduleStrategicResearch', 'findStrategicNearby', 'refreshStrategicNearby', 'resolveStrategicNearbyCentre', 'measureStrategicNearby'])('flags %s: it asks Google or Instagram', (field) => {
    expect(reachesOutside('MUTATION', field)).toBe(true);
  });

  it('does not flag the strategic mutations that stay inside Duncit', () => {
    for (const field of ['cancelStrategicResearch', 'calculateStrategicCompatibility', 'saveStrategicShortlist', 'updateStrategicSettings', 'saveStrategicNearbyShortlist', 'readStrategicNearbyPdf', 'updateStrategicNearbySettings']) expect(reachesOutside('MUTATION', field)).toBe(false);
  });

  it('does not flag mutations that only change Duncit data', () => {
    expect(reachesOutside('MUTATION', 'createPod')).toBe(false);
    expect(reachesOutside('MUTATION', 'deletePod')).toBe(false);
    expect(reachesOutside('MUTATION', 'adminCancelPod')).toBe(false);
  });

  it('never flags a query, even one named like an outward action', () => {
    expect(reachesOutside('QUERY', 'podsTable')).toBe(false);
    expect(reachesOutside('QUERY', 'sentEmails')).toBe(false);
    expect(reachesOutside('QUERY', 'sendLogs')).toBe(false);
  });
});

describe('money-out mutations (withdrawals and Send Money)', () => {
  it.each(['decideWithdrawal', 'reviewWithdrawal', 'sendMoney', 'retryWithdrawalPayout', 'retrySendMoneyTransfer'])(
    'requires the person to confirm %s before it runs',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
  );

  it('does not ask for confirmation to read the review dialog, the audit trail or the transfer log', () => {
    for (const field of ['withdrawalReview', 'payoutAuditTable', 'sendMoneyTransfersTable', 'sendMoneyRecipients']) {
      expect(needsConfirmation('QUERY', field)).toBe(false);
      expect(riskOf('QUERY', field)).toBe('READ');
    }
  });

  it('tells the caller Send Money reaches outside Duncit', () => {
    expect(reachesOutside('MUTATION', 'sendMoney')).toBe(true);
    expect(reachesOutside('MUTATION', 'retryWithdrawalPayout')).toBe(true);
  });
});

describe('Reel Studio AI calls', () => {
  it.each(['sendReelMessage', 'generateReelIdeas', 'generateReelScript', 'generateReelVariants', 'generateReelVoiceover', 'generateReelSubtitles', 'recommendNextReel'])(
    '%s spends Duncit’s AI key, so the person must say yes first',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
  );

  it('lets a chat build the reel itself without asking: reading, adding stock and saving the spec', () => {
    for (const field of ['saveReelSpec', 'addReelStockAssets', 'applyReelStoryboard', 'createReelProject']) {
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    expect(needsConfirmation('QUERY', 'reelMediaSearch')).toBe(false);
  });
});

describe('social Inbox replies', () => {
  it.each(['sendSocialMessage', 'sendNewSocialMessage', 'sendSocialChatMessage', 'replyToSocialComment'])('%s writes to a real person as the brand, so the person must say yes first', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it('flags a direct message as reaching outside Duncit, and lets the queue be worked without asking', () => {
    expect(reachesOutside('MUTATION', 'sendSocialMessage')).toBe(true);
    expect(reachesOutside('MUTATION', 'sendNewSocialMessage')).toBe(true);
    expect(reachesOutside('MUTATION', 'sendSocialChatMessage')).toBe(true);
    for (const field of ['assignSocialConversation', 'setSocialConversationStatus', 'markSocialConversationRead', 'markSocialConversationsRead']) {
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    expect(needsConfirmation('QUERY', 'socialConversation')).toBe(false);
  });

  it('asks before a follower is written to, a paid list is read, a file is added or the limits change, and not before the list is looked at', () => {
    for (const field of ['sendSocialFollowerMessage', 'queueSocialFollowerMessages', 'readSocialFollowers', 'importSocialFollowers', 'updateSocialFollowerSettings', 'cancelSocialFollowerMessages']) {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
    for (const field of ['sendSocialFollowerMessage', 'queueSocialFollowerMessages', 'readSocialFollowers']) expect(reachesOutside('MUTATION', field)).toBe(true);
    for (const field of ['recordSocialFollowerMessage', 'setSocialFollowersDoNotMessage']) expect(needsConfirmation('MUTATION', field)).toBe(false);
    for (const field of ['socialFollowersTable', 'socialFollowerBulkPreview', 'socialFollowerSettings']) expect(needsConfirmation('QUERY', field)).toBe(false);
  });

  it('asks before the AI may answer people by itself, and not before a chat is mapped, read for sentiment or its photo refreshed', () => {
    for (const field of ['setSocialAutoReply', 'updateSocialDmAutomation']) expect(needsConfirmation('MUTATION', field)).toBe(true);
    for (const field of ['mapSocialConversation', 'analyseSocialConversation', 'refreshSocialParticipant', 'saveChatTheme']) {
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    for (const field of ['socialDmAutomation', 'socialChatLeadOptions', 'chatTheme']) expect(needsConfirmation('QUERY', field)).toBe(false);
  });

  it('asks before a comment is taken down or the comment automation is changed, and not before its settings are read', () => {
    expect(riskOf('MUTATION', 'deleteSocialComment')).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', 'deleteSocialComment')).toBe(true);
    expect(reachesOutside('MUTATION', 'deleteSocialComment')).toBe(true);
    expect(needsConfirmation('MUTATION', 'updateSocialCommentSettings')).toBe(true);
    expect(needsConfirmation('QUERY', 'socialCommentSettings')).toBe(false);
  });

  it('asks before a sent message is taken back or people’s messages leave as a file, and not before a chat is read, scored or reviewed', () => {
    expect(riskOf('MUTATION', 'deleteSocialMessage')).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', 'deleteSocialMessage')).toBe(true);
    expect(needsConfirmation('MUTATION', 'exportSocialChats')).toBe(true);
    for (const field of ['scoreSocialConversation', 'createSocialChatSummary']) expect(needsConfirmation('MUTATION', field)).toBe(false);
    for (const field of ['socialChatChannels', 'socialChatHistory', 'socialChatLinkInsights', 'socialChatLinkClicks', 'socialChatSummaries']) expect(needsConfirmation('QUERY', field)).toBe(false);
  });
});

describe('venue-offer pricing switches', () => {
  it.each(['setVenuePricingInclusion', 'setHostPricingInclusion'])(
    '%s changes what every new venue offer costs a pod and pays the venue, so the person must say yes first',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
      // It only changes Duncit data: nothing is sent or paid out.
      expect(reachesOutside('MUTATION', field)).toBe(false);
      expect(riskOf('MUTATION', field)).toBe('WRITE');
    }
  );

  it('reads the defaults and a host’s own switches without asking', () => {
    for (const field of ['venuePricingInclusionDefaults', 'myVenuePricingInclusion']) {
      expect(needsConfirmation('QUERY', field)).toBe(false);
      expect(riskOf('QUERY', field)).toBe('READ');
    }
  });
});

describe('Vobiz applications and numbers', () => {
  it.each(['pushTelephonyApp', 'attachTelephonyNumber', 'detachTelephonyNumber'])('%s changes where real calls go, so the person must say yes first', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it.each(['saveTelephonyApp', 'importTelephonyApps', 'checkTelephonyApps'])('%s changes nothing on Vobiz, so it runs without asking', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(false);
  });
});

describe('MCP coverage audit: writes that reach a real person or move value', () => {
  it.each([
    'callVenueLeadContact',
    'callHostLeadContact',
    'callEcommLeadContact',
    'callCrmLeadContact',
    'emailVenueLeadContact',
    'emailHostLeadContact',
    'emailEcommLeadContact',
    'emailCrmLeadContact',
    'startCrmAiCall',
    'startCrmPortalCall',
  ])('%s dials or mails a lead for real, so the person must say yes first', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    expect(reachesOutside('MUTATION', field)).toBe(true);
    expect(riskOf('MUTATION', field)).toBe('WRITE');
  });

  it('asks before a notification is pushed, and says it leaves Duncit for people’s phones', () => {
    expect(needsConfirmation('MUTATION', 'createNotification')).toBe(true);
    expect(reachesOutside('MUTATION', 'createNotification')).toBe(true);
    expect(riskOf('MUTATION', 'createNotification')).toBe('WRITE');
  });

  it('asks before a WhatsApp campaign messages its failed recipients again', () => {
    expect(needsConfirmation('MUTATION', 'retryWaCampaign')).toBe(true);
    expect(reachesOutside('MUTATION', 'retryWaCampaign')).toBe(true);
  });

  it.each(['updateCoinSettings', 'updateWithdrawalMinimums'])('%s changes what every member’s money is worth or when it can be paid out', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    // Settings only: nothing is sent or paid out by the change itself.
    expect(reachesOutside('MUTATION', field)).toBe(false);
    expect(riskOf('MUTATION', field)).toBe('WRITE');
  });

  it('leaves the lead edits, a notification being read and the settings reads beside them unconfirmed', () => {
    for (const field of ['updateVenueLead', 'createCrmReminder', 'markNotificationRead', 'markAllNotificationsRead']) {
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    for (const field of ['coinSettings', 'withdrawalMinimums', 'notificationsTable']) {
      expect(needsConfirmation('QUERY', field)).toBe(false);
      expect(reachesOutside('QUERY', field)).toBe(false);
    }
    expect(reachesOutside('MUTATION', 'markNotificationRead')).toBe(false);
  });
});

describe('MCP coverage audit against the CA tax review pack: settings that decide what buyers pay, get back or are taxed', () => {
  it.each(['updateFoodTaxDefaults', 'setVenueRentalDepositGst', 'updateGiftCardSettings', 'storeSaveSettings'])(
    '%s asks the person first, without sending anything itself',
    (field) => {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
      expect(reachesOutside('MUTATION', field)).toBe(false);
      expect(riskOf('MUTATION', field)).toBe('WRITE');
    }
  );

  it('asks before a venue’s cancellation refund tiers change, which it also tells the venue’s people about', () => {
    expect(needsConfirmation('MUTATION', 'setVenueCancellationTrigger')).toBe(true);
    expect(reachesOutside('MUTATION', 'setVenueCancellationTrigger')).toBe(true);
  });

  it('saves a commission offer draft without asking, asks before it changes, and before the Finance test switch', () => {
    expect(needsConfirmation('MUTATION', 'createCommissionOffer')).toBe(false);
    expect(needsConfirmation('MUTATION', 'updateCommissionOffer')).toBe(true);
    expect(needsConfirmation('MUTATION', 'updateFinanceSettings')).toBe(true);
  });

  it('leaves the reads of those settings unconfirmed', () => {
    for (const field of ['foodTaxDefaults', 'storeSettings', 'giftCardSettings', 'financeSettings']) {
      expect(needsConfirmation('QUERY', field)).toBe(false);
    }
  });
});

describe('external venues and timed offers', () => {
  it('asks the person before an offer is pushed to phones or a venue is decided', () => {
    for (const field of ['sendTimedOffer', 'decideHostVenueReview']) {
      expect(needsConfirmation('MUTATION', field)).toBe(true);
      expect(reachesOutside('MUTATION', field)).toBe(true);
      expect(riskOf('MUTATION', field)).toBe('WRITE');
    }
  });

  it('says running the venue checks again reaches outside, without a confirmation the console does not ask for', () => {
    expect(reachesOutside('MUTATION', 'recheckHostVenueReview')).toBe(true);
    expect(needsConfirmation('MUTATION', 'recheckHostVenueReview')).toBe(false);
  });

  it('leaves the reads of both unconfirmed', () => {
    for (const field of ['timedOffersTable', 'hostVenueReview', 'externalVenuesTable']) {
      expect(needsConfirmation('QUERY', field)).toBe(false);
      expect(reachesOutside('QUERY', field)).toBe(false);
    }
  });
});
