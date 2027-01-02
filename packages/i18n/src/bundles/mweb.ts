import type { NestedCatalogue } from '../catalogue';

/** Copy shared by mWeb and the native app — one namespace, one source. */
export const MWEB_BUNDLE: NestedCatalogue = {
  mweb: {
    a11y: {
      loading: 'Loading…',
      requiredLabel: '{label}, required',
      imageOf: 'Image {current} of {total}',
      skipToContent: 'Skip to main content',
      actionFor: '{action} {name}',
      leaderboardPeriod: 'Time period',
      surveyProgress: 'Interests picked',
      mainNavigation: 'Main navigation',
      unread: 'Unread',
      notificationsUnread: 'Notifications ({count} unread)',
      sponsoredTitle: 'Sponsored: {title}',
      sponsoredAd: 'Sponsored ad',
      unlike: 'Unlike',
      likeStory: 'Like story',
      unlikeStory: 'Unlike story',
      previousStory: 'Previous story',
      nextStory: 'Next story',
      goToStory: 'Go to story {number}',
      openStatusNumber: 'Open status {number}',
      seeLikes: '{count}, see who liked',
      openFiltersActive: 'Open filters ({count} active)',
      followTarget: '{action} {name}',
      messageSending: 'Sending',
      messageSent: 'Sent',
      messageSeen: 'Seen',
      notHelpful: 'Not helpful',
      starRating: '{rating} out of 5 stars',
      rateStars: 'Rate {stars} out of 5',
      messageFailed: 'Not sent',
      pauseSlideshow: 'Pause slideshow',
      playSlideshow: 'Play slideshow',
      openAttachment: 'Open attachment {name}',
    },
    common: {
      language: 'Language',
      languageHint: 'Choose the language for the app.',
      languageSaved: 'Language updated',
      goBack: 'Go back',
      accountHealth: 'Account Health',
      addAComment: 'Add a comment…',
      addressLine1: 'Address line 1',
      addScreenshots: 'Add screenshots',
      addStory: 'Add story',
      all: 'All',
      allAreas: 'All areas',
      allSupportTickets: 'All Support Tickets',
      amenities: 'Amenities',
      applyFilters: 'Apply filters',
      approved: 'Approved',
      approvedPayoutsByMonth: 'Approved payouts by month.',
      areYouSureYourIssueHas: 'Are you sure your issue has been resolved?',
      back: 'Back',
      bio: 'Bio',
      callbackRequest: 'Callback Request',
      cancel: 'Cancel',
      capacity: 'Capacity',
      category: 'Category',
      changePhoto: 'Change photo',
      chatWithUs: 'Chat with Us',
      city: 'City',
      clearSearch: 'Clear search',
      close: 'Close',
      closeFilters: 'Close filters',
      closeImage: 'Close image',
      closeNotifications: 'Close notifications',
      closeStatus: 'Close status',
      closeViewers: 'Close viewers',
      code: 'Code',
      comments: 'Comments',
      community: 'Community',
      contactTheClubAdmin: 'Contact the Club Admin',
      couldNotCreateTheTicketPlease: 'Could not create the ticket. Please try again.',
      couldNotSubmitYourFeedback: 'Could not submit your feedback.',
      couldNotSubmitYourReview: 'Could not submit your review.',
      country: 'Country',
      createPod: 'Create pod',
      createSupportTickets: 'Create Support Tickets',
      dateOfBirth: 'Date of birth',
      delete: 'Delete',
      deleteComment: 'Delete comment',
      deleteDraft: 'Delete draft?',
      deleteDraft2: 'Delete draft',
      deleteStory: 'Delete story?',
      describeTheProblemOrShareYour: 'Describe the problem or share your idea',
      description: 'Description',
      discard: 'Discard',
      done: 'Done',
      downloadTranscript: 'Download transcript',
      downloadWordTranscript: 'Download Word transcript',
      editPhoto: 'Edit photo',
      email: 'Email',
      emailAddress: 'Email address',
      emailTranscript: 'Email transcript',
      emailVerified: 'Email verified.',
      enterOtp: 'Enter OTP',
      facilities: 'Facilities',
      fileIsTooLargeMax: 'File is too large (max {max} MB)',
      filter: 'Filter',
      filterPodsByMonth: 'Filter pods by month',
      filters: 'Filters',
      firstName: 'First name',
      groupChat: 'Group chat',
      guestsPerPodOverTime: 'Guests per pod over time.',
      hostEarnings: 'Host Earnings',
      imageIsTooLargeMax: 'Image is too large (max {max} MB)',
      jumpToLatest: 'Jump to latest',
      lastName: 'Last name',
      lastUpdated: 'Last updated',
      lifetimeEarnings: 'Lifetime earnings',
      live: 'Live',
      location: 'Location',
      logout: 'Logout',
      manageAccount: 'Manage Account',
      markAllAsRead: 'Mark all as read',
      markAsResolved: 'Mark as resolved?',
      message: 'Message',
      monthlyHostEarnings: 'Monthly Host Earnings',
      // What the transport says when it could not reach the API at all, and
      // when it reached it but gave up waiting. Both are shown in place of the
      // library's own wording, which describes the socket rather than the fix.
      networkUnavailable:
        'Unable to connect to server. Please check your internet connection and try again.',
      noContinueConversation: 'No, continue conversation',
      openAccountMenu: 'Open account menu',
      openPod: 'Open pod',
      openPost: 'Open post',
      openYourProfile: 'Open your profile',
      paid: 'Paid',
      participantTrend: 'Participant Trend',
      pending: 'Pending',
      pendingApproval: 'Pending approval',
      perks: 'Perks',
      phone: 'Phone',
      phoneNumber: 'Phone number',
      pincode: 'Pincode',
      pleasePickAStarRating: 'Please pick a star rating.',
      pod: 'Pod',
      podsCompleted: 'Pods completed',
      podStatusDistribution: 'Pod Status Distribution',
      policies: 'Policies',
      previewYourVideoStory: 'Preview your video story',
      previous: 'Previous',
      price: 'Price',
      quickNoteOptional: 'Quick note (optional)',
      raised: 'Raised',
      reason: 'Reason',
      reasonOptional: 'Reason (optional)',
      remove: 'Remove',
      removeAttachment: 'Remove attachment',
      removePhoto: 'Remove photo',
      removePhoto2: 'Remove photo?',
      reportAProblem: 'Report a Problem',
      requestTimedOut: 'This is taking longer than usual. Check your connection and try again.',
      resetFilters: 'Reset filters',
      rotate: 'Rotate',
      screenshotsOptional: 'Screenshots (optional)',
      search: 'Search',
      searchClubs: 'Search clubs',
      searchForTopicsOrQuestions: 'Search for topics or questions…',
      searchQuestionsEGRefundHost: 'Search questions, e.g. refund, host',
      searchSavedPods: 'Search saved pods…',
      searchState: 'Search state',
      seeWhoViewedThisStory: 'See who viewed this story',
      selectedLocationMap: 'Selected location map',
      selectLocation: 'Select location',
      sendImage: 'Send image',
      sendMessage: 'Send message',
      share: 'Share',
      shareProfile: 'Share profile',
      shareYourExperienceOptional: 'Share your experience (optional)',
      shop: 'Shop',
      somethingWentWrong: 'Something went wrong',
      sort: 'Sort',
      startAConversation: 'Start a conversation',
      startAConversationWithSupport: 'Start a conversation with support',
      state: 'State',
      subject: 'Subject',
      superCategory: 'Super category',
      tellUsYourCategorySoWe: 'Tell us your category so we can ask the right questions.',
      thisInProgressPodWillBe: 'This in-progress pod will be permanently removed.',
      thisMonth: 'This month',
      thisStoryWillBeRemovedFor: 'This story will be removed for everyone.',
      title: 'Title',
      totalPods: 'Total Pods',
      typeAMessage: 'Type a message',
      upcoming: 'Upcoming',
      upcomingOngoingCompletedAndCancelled: 'Upcoming, ongoing, completed and cancelled.',
      values: 'Values',
      venue: 'Venue',
      venueSecurity: 'Venue Security',
      verification: 'Verification',
      verify: 'Verify',
      videoIsTooLargeMax: 'Video is too large (max {max} MB)',
      viewPhoto: 'View photo',
      wallet: 'Wallet',
      whatsappNumber: 'WhatsApp number',
      whatWeDo: 'What We Do',
      whoWeAre: 'Who We Are',
      writeAReply: 'Write a reply…',
      yesMarkAsResolved: 'Yes, mark as resolved',
      yourName: 'Your name',
      yourPods: 'Your Pods',
      yourProfilePictureWillBeRemoved: 'Your profile picture will be removed.',
      zoomImage: 'Zoom image',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      continue: 'Continue',
      tapForDetails: 'Tap for details',
    },
    // Android hardware-back exit guard. Native-only copy in the shared bundle,
    // like mweb.openInApp.* below: a browser tab cannot be exited, so mWeb has
    // nothing to render here and rule 27 has no parity to keep.
    exitConfirm: {
      title: 'Leave Duncit?',
      message: 'Pressing back again will close the app.',
      confirm: 'Close app',
      cancel: 'Stay',
    },
    // Server-side meta tags (app/mweb/server) — the <title> and the OG/Twitter
    // card copy a crawler sees for every mWeb page. Entity pages (pod, club,
    // profile, post, venue, product) show the entity's own data; these are the
    // page titles, the templates around entity names, and the fallbacks.
    meta: {
      appName: 'Duncit',
      defaultDescription: 'Discover clubs, pods, and meetups near you.',
      pod: { description: 'Book your spot and meet people over this pod on Duncit.' },
      podFeedback: {
        title: 'Rate {name}',
        description: 'Tell the host how this pod went.',
      },
      podMedia: {
        title: 'Photos from {name}',
        description: 'Add your photos and videos from this pod.',
      },
      club: { description: 'Follow this club to catch its next pods on Duncit.' },
      publicProfile: { description: 'See their posts and pods on Duncit.' },
      post: {
        title: 'Post by {name}',
        description: 'See this post on Duncit.',
      },
      venue: { description: 'See photos, capacity and upcoming pods at this venue.' },
      hostPage: { description: 'See the pods this host runs on Duncit and join the next one.' },
      product: { description: 'Shop this product on Duncit.' },
      // A not-yet-launched city's waitlist link, as "Send this to your friends" shares it.
      cityLaunch: {
        title: 'Duncit is coming to {name}',
        description:
          'Share it with your friends and be among the first to experience Duncit when we launch.',
      },
      home: {
        title: 'Discover pods near you',
        description: 'Find clubs, pods, and meetups happening around you.',
      },
      menu: { title: 'Menu' },
      profile: { title: 'My profile' },
      follow: { title: 'Followers & following' },
      account: { title: 'Account' },
      venues: {
        title: 'Venues',
        description: 'Browse venues that host pods near you.',
      },
      becomeHost: { title: 'Become a host' },
      registerVenue: { title: 'Register your venue' },
      survey: { title: 'Partner survey' },
      hostsVenues: { title: 'Hosts & venues' },
      hostDashboard: { title: 'Host dashboard' },
      verification: { title: 'Verification' },
      hostManage: { title: 'Host studio' },
      autoPodsVenue: { title: 'Auto Pods for your venue' },
      autoPodsHost: { title: 'Auto Pods to host' },
      autoPodsClub: { title: 'Auto Pods for your club' },
      podAttendance: { title: 'Mark attendance' },
      hostApply: { title: 'Apply to host' },
      wallet: { title: 'Wallet' },
      createPod: { title: 'Create a pod' },
      podPending: { title: 'Pod under review' },
      earn: {
        title: 'Earn with Duncit',
        description: 'Host pods, list venues, or partner your brand to earn on Duncit.',
      },
      tourGuide: { title: 'Tour guide' },
      productsManage: { title: 'Manage products' },
      venuesManage: { title: 'Manage venues' },
      venueEarnings: { title: 'Venue earnings' },
      workshopEventRequests: { title: 'Workshop & event requests' },
      changeRequests: { title: 'Change requests' },
      venueHealth: { title: 'Venue health' },
      venuePricing: { title: 'Venue pricing' },
      venueSettings: { title: 'Venue settings' },
      clubStudio: { title: 'Club studio' },
      clubDashboard: { title: 'Club dashboard' },
      clubMonitoring: { title: 'Pod monitoring' },
      clubPods: { title: 'Club pods' },
      clubPodEditor: { title: 'Club pod' },
      clubEdit: { title: 'Edit club' },
      faqs: { title: 'FAQs' },
      tutorials: { title: 'Learnings', description: 'Short videos that show you how to get the most out of Duncit.' },
      policies: { title: 'Policies' },
      podIdeas: {
        title: 'Pod ideas',
        description: 'Vote on pod ideas or pitch your own.',
      },
      referral: {
        title: 'Refer & earn',
        description: 'Invite friends to Duncit and you both earn coins.',
      },
      coin: { title: 'Duncit Coin' },
      leaderboard: { title: 'Leaderboard' },
      gigJobs: {
        title: 'Gig Jobs',
        description: 'Gigs for events and workshops — photographers, caterers, DJs, sponsors and more, posted by hosts, venues and brands.',
      },
      gigPost: { title: 'Post a gig' },
      gigEdit: { title: 'Edit gig' },
      myGigs: { title: 'My gig posts' },
      gigDetail: { title: 'Gig' },
      freelancerProfile: { title: 'Freelancer profile' },
      badges: {
        title: 'Badges',
        description: 'Every Duncit badge, what it takes to unlock it, and how far along you are.',
      },
      membership: {
        title: 'Membership',
        description: 'Duncit membership tiers — what each one gets you, and what it costs.',
      },
      giftCards: {
        title: 'Gift cards',
        description: 'Buy a Duncit gift card for any category or the Pod Shop, and share it by email or link.',
      },
      giftCardsCheckout: { title: 'Gift card checkout' },
      giftCardRedeem: {
        title: 'Redeem a gift card',
        description: 'Enter a gift card code and its full value lands in your Duncit Coins.',
      },
      giftCardClaim: {
        title: 'You received a gift card',
        description: 'Open your Duncit gift card and redeem it into Duncit Coins.',
      },
      podPlans: { title: 'Pod plans' },
      podHistory: { title: 'Pod history' },
      booking: { title: 'Your booking' },
      support: { title: 'Support' },
      sos: { title: 'Emergency SOS' },
      callback: { title: 'Request a callback' },
      supportTickets: { title: 'Support tickets' },
      liveTickets: { title: 'Live tickets' },
      allTickets: { title: 'All tickets' },
      feedback: { title: 'Feedback' },
      grievance: { title: 'Grievance' },
      ticket: { title: 'Ticket' },
      liveChat: { title: 'Live chat' },
      accountHealth: { title: 'Account health' },
      commPreference: { title: 'Communication preferences' },
      mailPreference: { title: 'Mail preferences' },
      whatsappPreference: { title: 'WhatsApp preferences' },
      marketingPreference: { title: 'Offers and news' },
      smsPreference: { title: 'SMS preferences' },
      signupSurvey: { title: 'Tell us about you' },
      signupWhatsapp: { title: 'WhatsApp updates' },
      signupReferral: { title: 'Referral code' },
      checkout: { title: 'Checkout' },
      cart: { title: 'Cart' },
      shop: {
        title: 'Shop',
        description: 'Shop products from pods and brands on Duncit.',
      },
      orders: { title: 'Orders' },
      addressBook: { title: 'Address book' },
      explore: {
        title: 'Explore',
        description: 'Watch reels from pods happening near you.',
      },
      previousPods: { title: 'Previous pods' },
      happeningNearby: { title: 'Happening nearby' },
      search: { title: 'Search' },
      podOrdering: { title: 'What you see first' },
      howToBook: { title: 'How to book a pod' },
      saved: { title: 'Saved' },
      contacts: { title: 'Your Contacts on Duncit' },
      clubs: { title: 'Clubs' },
      chats: { title: 'Chats' },
      register: {
        title: 'Create your account',
        description: 'Join Duncit to discover clubs, pods, and meetups near you.',
      },
      login: { title: 'Log in' },
      forgotPassword: { title: 'Forgot password' },
      resetPassword: { title: 'Reset password' },
    },
    account: {
      preferences: 'Preferences',
      // The @handle. It is minted by the server at signup and changed from Edit
      // profile, where the field is debounce-checked against the server and the
      // status line below is whichever of these the answer came back as.
      username: {
        label: 'Username',
        placeholder: 'your-handle',
        hint: 'Lowercase letters, numbers and hyphens. Links you have already shared will stop working if you change it.',
        linkLabel: 'Your profile link',
        checking: 'Checking availability…',
        available: '@{username} is available.',
        current: 'This is your username.',
        format: 'Use 3–30 lowercase letters, numbers and single hyphens.',
        taken: 'That username is already taken.',
        reserved: 'That username is reserved.',
        saveFailed: 'That username could not be saved — somebody may have just taken it. Try another one.',
        copyLink: 'Copy profile link',
        linkCopied: 'Profile link copied',
      },
      // Profile > Connected accounts. mWeb and native render the same section
      // (rule 27) over the same myConnectedAccounts query.
      connected: {
        title: 'Connected accounts',
        subtitle: 'Services you can use to sign in to Duncit.',
        emailLabel: 'Email and password',
        emailOn: 'Active',
        emailOff: 'Not set',
        googleLabel: 'Google',
        googleNotConnected: 'Not connected',
        linkedOn: 'Connected on {date}',
        connect: 'Connect',
        disconnect: 'Disconnect',
        connected: 'Google connected',
        disconnected: 'Google disconnected',
        // The lock-out guard: Google is the only way in, so the action is
        // disabled rather than allowed to strand the user.
        onlyMethodHint:
          'Google is currently the only way to sign in to this account. Set a password before disconnecting it.',
        disconnectTitle: 'Disconnect Google?',
        disconnectMessage:
          'You will no longer be able to sign in with Google. Your email and password keep working.',
        connectFailed: 'Could not connect Google. Please try again.',
        disconnectFailed: 'Could not disconnect Google. Please try again.',
      },
      addAddress: 'Add address',
      addressLine2: 'Address line 2',
      /*
        Profile > Password. Which pair of these renders is decided by whether
        the account HAS a password: one that signed up with Google has none, so
        it is creating its first rather than changing one it never set.
      */
      password: 'Password',
      changePassword: 'Change password',
      changePasswordHint: 'Change your password with an email verification code.',
      createPassword: 'Create password',
      createPasswordHint:
        'You signed in with Google. Create a password so you can also sign in with your email.',
      passwordNeedsEmail:
        'Add an email address to set a password. The code that confirms it is sent there.',
      passwordCreated: 'Password created',
      // The short labels the native row uses, where the full sentence does not fit.
      changeAction: 'Change',
      createAction: 'Create',
      couldNotSaveProfile: 'Could not save profile.',
      couldNotSaveProfile2: 'Could not save profile',
      couldNotSaveYourLanguage: 'Could not save your language',
      couldNotSendTheOtp: 'Could not send the OTP',
      default: 'Default',
      deleteAccount: 'Delete account',
      deleteYourAccount: 'Delete your account?',
      discardUnsavedChanges: 'Discard unsaved changes?',
      editProfile: 'Edit profile',
      // Profile settings as grouped rows.
      editShort: 'Edit',
      groupDetails: 'Your details',
      groupAccount: 'Account',
      groupSecurity: 'Security and data',
      profileComplete: 'Profile {percent}% complete',
      finishProfile: 'Finish',
      verified: 'Verified',
      healthGood: 'Good',
      healthFair: 'Fair',
      healthAttention: 'Needs attention',
      privateProfile: 'Private profile',
      privateProfileHint: 'Only followers see your posts and status',
      connectedHint: 'Google and email sign-in',
      securityTitle: 'Security',
      securityHint: 'Password and account deletion',
      emailVerificationOtp: 'Email verification OTP',
      invalidOtp: 'Invalid OTP',
      keepEditing: 'Keep editing',
      // Prefilled into the label field on a NEW address, so it is copy the user
      // reads and edits before saving — not an enum. What they save is their
      // own text, which is why translating the default is safe here.
      addressLabelDefault: 'Home',
      labelHomeOffice: 'Label (Home, Office…)',
      landmark: 'Landmark',
      passwordUpdated: 'Password updated',
      profileCompletion: 'Profile completion',
      profileSettings: 'Profile Settings',
      receiverName: 'Receiver name',
      resendOtp: 'Resend OTP',
      didntGetIt: 'Didn’t get it?',
      saveAddress: 'Save address',
      sendCode: 'Send code',
      somethingWentWrong: 'Something went wrong.',
      thisPermanentlyDeletesYourAccountAnd: 'This permanently deletes your account and data. This action cannot be undone.',
      togglePrivateAccount: 'Toggle private account',
      // How you are named in a club's WhatsApp attendee list (mWeb and native, one set of keys).
      attendeeName: {
        title: 'Your name in club WhatsApp groups',
        hint: 'When a club posts who is coming to a pod, this is how you appear. Your number is never shown.',
        FIRST_NAME: 'First name only',
        FULL_NAME: 'Full name',
        ANONYMOUS: 'Don’t show my name (counted as Guest)',
        saveFailed: 'Your choice could not be saved. Try again.',
      },
      /*
        Account deletion. mWeb and native render the same flow (rule 27) over
        the same two mutations, so the copy is one set of keys.

        The wording is deliberate: nothing here promises an immediate deletion,
        because nothing is deleted immediately any more. The tap files a request
        a person in the Tech portal carries out, and the account keeps working
        until they do — so a member who taps this by mistake loses nothing, and
        one who means it is told what actually happens next.
      */
      deletion: {
        action: 'Request account deletion',
        subtitle: 'Ask us to remove your account and everything on it.',
        confirmTitle: 'Request account deletion?',
        /*
          `confirmSealed` REPLACES the old `confirmMessage` / `confirmMessageDays`
          rather than rewording them, and the rename is the whole point.

          Confirming now ENDS the session and closes the account to further
          sign-ins; the old copy promised the opposite ("you can withdraw it any
          time"). Editing those strings in place would not have fixed anything
          in production: the client prefers the server's Localization data over
          this fallback, "Import app keys" never overwrites a translation that
          already exists, and the old English is already sitting in that table.
          The correction only reaches a screen under a key the seeder has never
          seen before.

          The second variant quotes the window the admin actually configured.
          Quoting the real number matters: it is the date the server stamps on
          the request, and the one the member will be held to.
        */
        confirmSealed:
          'This cannot be undone from the app. We will email you a 6-digit code to confirm it is you, and once you enter it you will be signed out of every device and will not be able to sign in again. To stop the deletion after that you will need to contact support.',
        confirmSealedDays:
          'Your account and everything on it will be deleted {days} days from now. We will email you a 6-digit code to confirm it is you — once you enter it you are signed out of every device and cannot sign in again, so contact support if you change your mind during those {days} days.',
        // An account with no email address confirms with a WhatsApp code.
        confirmSealedWhatsapp:
          'This cannot be undone from the app. We will send you a 6-digit code on WhatsApp to confirm it is you, and once you enter it you will be signed out of every device and will not be able to sign in again. To stop the deletion after that you will need to contact support.',
        confirmSealedDaysWhatsapp:
          'Your account and everything on it will be deleted {days} days from now. We will send you a 6-digit code on WhatsApp to confirm it is you — once you enter it you are signed out of every device and cannot sign in again, so contact support if you change your mind during those {days} days.',
        otpSentWhatsapp: 'Code sent on WhatsApp.',
        otpHintWhatsapp: 'The code we sent on WhatsApp',
        confirmCta: 'Send code',
        otpSent: 'Code sent to your email.',
        otpIntro: 'Enter the code to send your deletion request.',
        otpLabel: '6-digit code',
        otpHint: 'The code we emailed you',
        otpPlaceholder: '123456',
        reasonLabel: 'Why are you leaving?',
        reasonHint: 'Optional — it goes to the person reviewing your request.',
        reasonPlaceholder: 'Tell us what went wrong…',
        submit: 'Send deletion request',
        submitting: 'Sending…',
        didntGetIt: 'Didn’t get it?',
        resend: 'Resend code',
        resending: 'Resending…',
        // The banner that replaces the button once a request is open.
        pendingTitle: 'Deletion requested',
        pendingBody:
          'Our team is reviewing your request. Your account works normally until they remove it.',
        pendingRef: 'Reference {code}',
        pendingOn: 'Requested on {date}',
        deletesOn: 'Your account will be deleted on {date}',
        withdraw: 'Withdraw request',
        withdrawing: 'Withdrawing…',
        withdrawn: 'Deletion request withdrawn.',
        // Filing the request signs the member out, so this dialog is the last
        // thing they see — it has to carry the date and the reference with it.
        submittedTitle: 'Deletion request received',
        submittedOn: 'Your account and everything on it will be deleted on {date}.',
        // Replaces `submittedBody` under a new name, same reason as
        // confirmSealed above: it used to tell people to sign back in to change
        // their mind, and signing back in is exactly what no longer works.
        // Quote the reference — it is the only handle they have left once the
        // session is gone.
        submittedSealed:
          'You have been signed out of every device and this account can no longer sign in. Keep the reference below: it is what support will ask for if you change your mind before that date.',
        signOutNow: 'Sign out',
        // ...and this is that question, asked on the next sign-in.
        noticeTitle: 'Your account is scheduled for deletion',
        noticeDaysLeft: '{count} days left to change your mind.',
        noticeBody:
          'You asked us to delete your account. Everything on it goes on that date and cannot be brought back. Withdraw the request and nothing changes.',
        noticeKeep: 'Keep the request',
        validation: {
          otpPattern: 'Enter the 6 digit code',
          reasonTooLong: 'Please keep this under 1000 characters',
        },
      },
      youHaveUnsavedChangesClosingNow: 'You have unsaved changes. Closing now will lose them.',
      yourPasswordHasBeenChangedSuccessfully: 'Your password has been changed successfully.',
      yourPasswordHasBeenCreatedSuccessfully:
        'Your password is set. You can now sign in with your email and password too.',
      enterYourCity: 'Enter your city',
      // The heading over the three read-only contact rows in Edit profile.
      // Read-only because each of them is changed on its own, behind a
      // one-time code sent to the new value.
      contactDetails: 'Contact details',
      yourCityUsedToSurfacePods: 'Your city — used to surface pods and clubs near you.',
    },
    // The auth journey — login, signup, forgot password, reset password. mWeb
    // and the native app render the SAME screens (rule 27), so a key here is
    // used by BOTH surfaces unless its comment says which surface renders it.
    // `auth.*` holds the atoms more than one auth screen needs; the four screen
    // groups below hold what only that screen says.
    // The first-visit slider, before the login screen. Both apps render the same
    // three slides; the pictures come from Admin > Login Pages.
    intro: {
      findTitle: 'Find pods near you',
      findBody: 'Small meetups around you, any day of the week.',
      meetTitle: 'Meet people, not feeds',
      meetBody: 'Join a pod and spend an evening with real people.',
      ticketTitle: 'Your ticket, where you want it',
      ticketBody: 'On email, on WhatsApp, or both.',
      getStarted: 'Get started',
      // The login screen's button back to these slides.
      gettingStarted: 'Getting started',
      alreadyMember: 'Already a member?',
      logIn: 'Log in',
      slideOf: 'Slide {current} of {total}',
    },
    // Login and signup on one screen: one box takes a mobile number or an email.
    quickAuth: {
      identifierLabel: 'Mobile number or email',
      continue: 'Continue',
      checking: 'Checking…',
      welcomeTitle: 'Welcome back',
      welcomeSubtitle: 'Your next plan is waiting.',
      createAccount: 'Create account',
      change: 'Change',
      logIn: 'Log in',
      emailCodeInstead: 'Email me a code instead',
      emailMeCode: 'Email me a code',
      wrongPassword: 'That password does not match. Try again or use a code.',
      whatsappCodeTitle: 'Check WhatsApp',
      whatsappCodeSent: 'OTP sent on WhatsApp',
      emailCodeTitle: 'Check your email',
      codeLoginBody: 'We sent a 6 digit code to {destination}. It logs you in as soon as you type it.',
      codeLabel: '6 digit code',
      usePasswordInstead: 'Use password instead',
      changeNumber: 'Change number',
      sendingTitle: 'Sending your code…',
      sendingWhatsapp: 'To {destination} on WhatsApp',
      sendingEmail: 'To {destination} by email',
      sendingHint: 'Usually a few seconds',
      signupTitle: 'Join Duncit',
      emailFree: 'This email is free to use',
      numberFree: 'This number is free to use',
      codeOnWhatsapp: 'We will send a code on WhatsApp',
      passwordRule: 'At least 8 characters. No need to type it twice.',
      consentLabel: 'I’m {years}+ and accept all policies',
      zeroTolerance:
        'Duncit has zero tolerance for objectionable content and abusive users.',
      seeAll: 'See all',
      policiesTitle: 'Duncit policies',
      policiesSubtitle: 'Tap one to read it.',
      sendWhatsappCode: 'Send code on WhatsApp',
      haveReferral: 'Have a referral code?',
      haveAccount: 'Have an account?',
      almostThereTitle: 'Almost there',
      codeSignupBody: 'Enter the code we sent to {destination} on WhatsApp.',
      wrongNumber: 'Wrong number?',
      edit: 'Edit',
      verifyNoticeTitle: 'Verify your email',
      verifyNoticeBody: 'Verify {email} to get receipts and tickets there.',
      verifyNoticeAction: 'Send code',
      settingUpTitle: 'Setting things up',
      settingUpAccount: 'Account created',
      settingUpPods: 'Finding pods near you',
      settingUpReady: 'Ready',
      // The new doors ask a Google or Apple account for one tick only. The old
      // mweb.login.*NotFoundDetail texts stay for app versions that ask more.
      googleNotFoundDetail:
        'We will carry this Google sign-in into the next step — you only need to confirm your age and accept the policies. Nothing is created until you finish.',
      appleNotFoundDetail:
        'We will carry this Apple sign-in into the next step — you only need to confirm your age and accept the policies. Nothing is created until you finish.',
    },
    auth: {
      emailLabel: 'Email',
      emailPlaceholder: 'hello@duncit.com',
      passwordLabel: 'Password',
      passwordHint: 'At least 8 characters',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      dateOfBirth: 'Date of birth',
      or: 'OR',
      orEmail: 'OR EMAIL',
      backToLogin: 'Back to login',
      close: 'Close',
      appVersion: 'App version {version}',
      somethingWentWrong: 'Something went wrong',
      // Google sign-in. mWeb renders Google's OWN button, which Google labels
      // and localises itself — only the native button's label is ours.
      googleContinue: 'Continue with Google',
      googleFailed: 'Google sign-in failed.',
      googleNoIdToken: 'Google did not return an id token.',
      // Shown from the tap until the account is settled: the browser hand-off
      // and the token exchange after it are both slow enough to look broken
      // without it.
      googleConnecting: 'Connecting to Google…',
      // Sign in with Apple. Both surfaces render their own Apple button, so
      // its label is ours on both — one wording to sign in, one to sign up.
      appleSignIn: 'Sign in with Apple',
      // The round provider buttons' captions on the redesigned auth screens.
      googleShort: 'Google',
      appleShort: 'Apple',
      appleSignUp: 'Sign up with Apple',
      appleConnecting: 'Connecting to Apple…',
      appleFailed: 'Apple sign-in failed. Please try again.',
      truecallerShort: 'Truecaller',
      truecallerSignIn: 'Sign in with Truecaller',
      truecallerSignUp: 'Sign up with Truecaller',
      truecallerFailed: 'Truecaller sign-in failed. Please try again.',
      truecallerNotInstalled: 'Truecaller isn’t installed on this phone. Use another way to continue.',
      truecallerDeclined: 'Truecaller didn’t share your number. Use another way to continue.',
      // The Terms & Privacy footer. The lead-in changes per screen and the two
      // links must stay tappable inside the sentence, so it is assembled from
      // parts rather than one template with markup in it.
      legalContinue: 'By continuing,',
      legalSignIn: 'By signing in,',
      legalSignUp: 'By signing up,',
      legalAgree: 'you agree to our',
      legalAnd: 'and',
      terms: 'Terms & Conditions',
      privacy: 'Privacy Policy',
      // The light/dark switch at the foot of every auth screen. Both apps keep
      // their own theme choice, so both render it (rule 27) — it is offered as
      // two named segments rather than a bare icon because it is the first
      // control a signed-out person meets and has to explain itself.
      themeLight: 'Light',
      themeDark: 'Dark',
      switchToLight: 'Switch to light mode',
      switchToDark: 'Switch to dark mode',
      toggleColorMode: 'Toggle color mode',
      // Zod messages. They are copy like any other — the person who reads them
      // is the person filling the form in.
      validation: {
        emailRequired: 'Email is required',
        emailInvalid: 'Enter a valid email',
        passwordMin: 'Min 8 characters',
        passwordTooLong: 'Password is too long',
        passwordsMismatch: 'Passwords do not match',
        identifierRequired: 'Enter your mobile number or email',
        identifierInvalid: 'Enter a valid email or mobile number',
        dialMismatch: 'That number has another country code. Pick it from the list first.',
      },
    },
    login: {
      title: 'Welcome',
      titleAccent: 'back!',
      subtitle: 'Discover local events, meet new people, and be part of your community.',
      // The three feature chips under the landing step's heading.
      chipLocalEvents: 'Local Events',
      chipMeetPeople: 'Meet People',
      chipNearbyPods: 'Nearby Pods',
      avatarsCaption: 'New pods are waiting for your crew today',
      passwordPlaceholder: 'Enter password',
      // The redesigned landing step. Sign-in is a CHOICE of method now, so the
      // screen offers the two and the email/password boxes live one step in —
      // which is also where "Forgot password?" belongs, since it is only ever
      // about the password.
      continueWithPassword: 'Continue with Password',
      continueWithOtp: 'Continue with OTP',
      chooseMethod: 'How would you like to sign in?',
      passwordStepTitle: 'Sign in with',
      passwordStepTitleAccent: 'password',
      passwordStepSubtitle: 'Enter the email and password you registered with.',
      backToOptions: 'Back to sign-in options',
      submit: 'Log me in',
      // mWeb only — the native button swaps its label for a spinner.
      submitting: 'Signing in…',
      forgotPassword: 'Forgot password?',
      // Native only — mWeb's Google button is rendered by Google.
      googleSignIn: 'Sign in with Google',
      newHere: 'New here?',
      createOne: 'Create an account',
      // Google knows them, Duncit does not. An invitation rather than a
      // refusal: the credential they just signed in with is carried straight
      // into signup, so "yes" continues instead of starting over. Both
      // surfaces show it — the copy names what is still missing, because a
      // Google credential carries neither a number nor a birthday.
      googleNotFoundTitle: 'No Duncit account yet',
      googleNotFoundBody:
        'We could not find a Duncit account for {email}. Would you like to create one?',
      googleNotFoundDetail:
        'We will carry this Google sign-in into the next steps — you only need to add your WhatsApp number and confirm your age. Nothing is created until you finish.',
      googleNotFoundAction: 'Create my account',
      googleNotFoundDismiss: 'Not now',
      // The consent step. An email/password account whose address matches a
      // verified Google account is offered the link rather than turned away —
      // granting it is the user's decision, so it is asked for in plain words.
      linkConsentTitle: 'Also sign in with Google?',
      linkConsentBody:
        'You registered {email} with an email and password. Allow Google to sign you in to this same account?',
      linkConsentDetail:
        'Your password keeps working. You can disconnect Google at any time from Profile → Connected accounts.',
      linkConsentAllow: 'Allow and continue',
      linkConsentDeny: 'Not now',
      linkConsentDenied:
        'Google was not connected. Sign in with your email and password, or try Google again to allow it.',
      linkConsentFailed: 'Could not connect Google. Please try again.',
      // The same invite and consent step, when the door was Apple. The title,
      // body, actions and "Not now" above are the provider-free half.
      appleNotFoundDetail:
        'We will carry this Apple sign-in into the next steps — you only need to add your WhatsApp number and confirm your age. Nothing is created until you finish.',
      appleLinkConsentTitle: 'Also sign in with Apple?',
      appleLinkConsentBody:
        'You registered {email} with an email and password. Allow Apple to sign you in to this same account?',
      appleLinkConsentDetail: 'Your email and password keep working as well.',
      appleLinkConsentDenied:
        'Apple was not connected. Sign in with your email and password, or try Apple again to allow it.',
      appleLinkConsentFailed: 'Could not connect Apple. Please try again.',
    },
    signup: {
      title: 'Join',
      titleAccent: 'Duncit.',
      subtitle: 'Create your account to discover pods nearby.',
      nameLabel: 'Name',
      namePlaceholder: 'Riya Sharma',
      emailPlaceholder: 'riya@duncit.com',
      // The number box only; its dial code is picked from a list and labelled
      // with mweb.common.code, which every other phone row on both apps uses.
      phonePlaceholder: '9876543210',
      phoneHint: 'We use this to reach you about your bookings.',
      // The stepper asks for the WhatsApp number by name, because step four
      // sends a code to it — 'phone' would not explain why.
      whatsappLabel: 'WhatsApp number',
      whatsappHint: 'We send your booking updates and your sign-up code here.',
      referralLabel: 'Referral code (optional)',
      referralHint: 'Have a friend’s code? Both of you earn coins.',
      passwordPlaceholder: 'Create a password',
      confirmPasswordLabel: 'Confirm Password',
      confirmPasswordPlaceholder: 'Re-enter password',
      // mWeb only — MUI X's picker carries a helper line under the box; the
      // native field says it through its validation message instead.
      dobHint: 'You must be at least {years} years old',
      // Both surfaces — the birthday is optional at signup and in the profile
      // editor, so the line under the box says so before it states the rule.
      dobOptionalHint: 'Optional. If you add it, you must be at least {years} years old',
      // The tick that replaced the required birthday (App Store 5.1.1): the age
      // is what signup needs, and {years} is the admin’s minimum joining age.
      ageConfirmLabel: 'I confirm I’m {years} or older',
      // Native only — its date of birth is typed as well as picked. The shape
      // comes from the admin's configured date pattern, never a literal.
      dobPlaceholder: '{format}',
      dobPick: 'Pick date of birth',
      submit: 'Create account',
      // mWeb only — the native button swaps its label for a spinner.
      submitting: 'Creating…',
      haveAccount: 'Already have an account?',
      logIn: 'Log in',
      // Signing UP with Google or Apple as somebody already on Duncit: asked the
      // moment the provider returns, before any number or code is asked for.
      existingAccountTitle: 'You’re already on Duncit',
      existingAccountBody: '{email} already has a Duncit account. Shall we log you in instead?',
      existingAccountLogin: 'Log me in',
      existingAccountCancel: 'Cancel',
      // The two surfaces enforce slightly different name-length and date rules,
      // so a few of these are rendered by one surface only. The character rule
      // (namePattern) is shared: both run PERSON_NAME from @duncit/regex.
      validation: {
        nameRequired: 'Name is required',
        namePattern: 'Name can use letters, spaces, apostrophes and periods only',
        nameMin: 'Name must be at least 2 characters',
        nameTooLong: 'Name is too long',
        confirmRequired: 'Please confirm your password',
        ageConfirmRequired: 'Please confirm you’re {years} or older to join Duncit',
        consentRequired: 'Confirm you’re {years} or older and accept the policies',
        dobInvalid: 'Enter a valid date of birth',
        dobFormat: 'Use the format {format}',
        dobMinAge: 'You must be at least {years} years old to join Duncit',
        // Phone is required and unique. The client says what shape is expected;
        // whether the number is already on another account is the server's
        // answer, and it arrives as the form's error line.
        phoneRequired: 'Phone number is required',
        phoneInvalid: 'Enter a phone number — digits only, 6 to 15',
        codeRequired: 'Country code is required',
        codeInvalid: 'Use a code like +91',
      },
    },
    // The four-step Join Duncit flow. Every word is rendered from
    // buildSignupStepperLabels in @duncit/utils, so both apps read one set.
    signupSteps: {
      whoTitle: 'About you',
      whoSubtitleBirthDate: 'Your name, your age, and a referral code if you have one.',
      contactTitle: 'How we reach you',
      contactSubtitle: 'Your WhatsApp number and email address.',
      securityTitle: 'Your password',
      securitySubtitle: 'Pick something only you would guess.',
      verifyTitle: 'Verify WhatsApp',
      verifySubtitle: 'Type the code we sent. Your account is created the moment your number answers.',
      stepOf: 'Step {current} of {total}',
      next: 'Continue',
      back: 'Back',
      createAccount: 'Create account',
      creating: 'Creating your account…',
      sendCode: 'Send code',
      sending: 'Sending…',
      verify: 'Verify number',
      verifying: 'Verifying…',
      codeSentTo: 'We sent a 6-digit code to {destination} on WhatsApp.',
      didntGetIt: 'Didn’t get it?',
      resend: 'Send again',
      testCode: 'Test code: {code}',
      // The Google door has no form behind it, so it asks on a step of its own
      // for the two things a Google account never tells us: the WhatsApp number
      // a code can be sent to, and the joining age (a tick; the birthday is optional).
      detailsTitle: 'A few details',
      detailsSubtitle: 'Google doesn’t share your WhatsApp number, so tell us here — your sign-up code goes to that number. Confirm your age too; your date of birth is optional.',
      appleDetailsSubtitle: 'Apple doesn’t share your WhatsApp number, so tell us here — your sign-up code goes to that number. Confirm your age too; your date of birth is optional.',
      truecallerVerified: 'Your number is verified with Truecaller. Finish your details — no WhatsApp code needed for this number.',
      sameAsMobile: 'This is also my mobile number',
      sameAsMobileHint: 'Untick if your mobile number is different — we will leave the phone number on your profile blank.',
      // The contact step asks the server about the email and the number as
      // they are typed, so a taken one is a correction beside its box rather
      // than a refusal on the code step after a code has already gone out.
      checkingAvailability: 'Checking availability…',
      emailTaken: 'This email is already registered. Log in instead, or use a different email.',
      phoneTaken: 'This number is already registered. Log in instead, or use a different number.',
    },
    forgotPassword: {
      title: 'Forgot',
      titleAccent: 'password?',
      subtitle: 'Enter your email and we’ll send you a 6-digit OTP to reset your password.',
      submit: 'Send reset OTP',
      submitting: 'Sending OTP…',
      unregistered: 'Unregistered User',
      newToDuncit: 'New to Duncit?',
      createAccount: 'Create Account',
      remembered: 'Remembered it?',
    },
    // The three-step recovery flow: pick a channel, prove the code, set the
    // password. Its own namespace rather than more keys under forgotPassword,
    // because every word is rendered from `buildPasswordRecoveryLabels` in
    // @duncit/utils and both apps read the same set.
    passwordRecovery: {
      emailName: 'Email',
      emailField: 'Email address',
      emailPlaceholder: 'riya@duncit.com',
      emailHint: 'We’ll email your code to this address.',
      phoneName: 'Phone',
      phoneField: 'Phone number',
      phonePlaceholder: '9876543210',
      phoneHint: 'We’ll send your code on WhatsApp to this number.',
      chooseTitle: 'Forgot',
      chooseTitleAccent: 'password?',
      chooseSubtitle: 'Choose where we should send your reset code.',
      sendCode: 'Send code',
      sending: 'Sending…',
      notFound: 'We couldn’t find an account with these details.',
      notSent:
        'We couldn’t send your code that way. Try the other option, or check that this is the right address.',
      newToDuncit: 'New to Duncit?',
      createAccount: 'Create Account',
      codeTitle: 'Enter your',
      codeTitleAccent: 'code',
      codeSubtitle: 'We sent a 6-digit code to {destination}.',
      codeLabel: '6-digit code',
      codeExpiry: 'The code is valid for {minutes} minutes and can be used once.',
      verify: 'Verify code',
      verifying: 'Verifying…',
      didntGetIt: 'Didn’t get it?',
      resend: 'Resend code',
      resending: 'Resending…',
      testCode: 'Test code: {code}',
      passwordTitle: 'Create a new',
      passwordTitleAccent: 'password',
      passwordSubtitle: 'Pick something you haven’t used on this account before.',
      savePassword: 'Save password',
      saving: 'Saving…',
      doneTitle: 'Password changed',
      doneTitleAccent: 'successfully',
      doneSubtitle:
        'You’ve been signed out everywhere else. Log in with your new password to continue.',
      continueToLogin: 'Continue to Login',
      back: 'Back',
      stepOf: 'Step {current} of {total}',
      rememberedIt: 'Remembered it?',
    },
    // Continue with OTP — passwordless sign-in. Only the words that DIFFER from
    // password recovery live here: the flow reuses the recovery steps and their
    // channel/code copy through buildOtpLoginLabels, which overrides these few.
    otpLogin: {
      title: 'Sign in with',
      titleAccent: 'a code',
      chooseSubtitle: 'Choose where we should send your sign-in code.',
      verify: 'Verify & sign in',
      verifying: 'Signing in…',
    },
    resetPassword: {
      title: 'Reset',
      titleAccent: 'password',
      subtitle: 'Enter the OTP sent to {email} and choose a new password.',
      // Stands in for the address when the reset step was reached without one.
      emailFallback: 'your email',
      otpLabel: '6-digit OTP',
      otpHint: '6-digit code',
      otpPlaceholder: '123456',
      newPasswordLabel: 'New password',
      newPasswordPlaceholder: 'Create a new password',
      confirmPasswordLabel: 'Confirm new password',
      confirmPasswordPlaceholder: 'Re-enter new password',
      submit: 'Reset password',
      submitting: 'Resetting…',
      didntGetIt: 'Didn’t get it?',
      resend: 'Resend OTP',
      // mWeb only — the native resend link has no in-flight label.
      resending: 'Resending…',
      successTitle: 'Password reset',
      successTitleAccent: 'successfully',
      successSubtitle:
        'Your password has been updated. You can now log in with your new password.',
      goToLogin: 'Go to login',
      validation: {
        otpInvalid: 'Enter the 6 digit OTP',
      },
    },
    // The "How to book a pod" page (howToBook in @duncit/utils). The answers must match the booking rules.
    howToBook: {
      title: 'How to book a pod',
      pickTitle: 'Pick a pod',
      pickText: 'Check the date, place and spots left',
      bookTitle: 'Book your spot',
      bookText: 'Pay for the seats you want. A free pod is one seat, with nothing to pay',
      ticketTitle: 'Get your ticket',
      ticketText: 'Find it any time in Pod History',
      enjoyTitle: 'Show up and enjoy',
      enjoyText: 'Show your ticket at the venue',
      questions: 'Common questions',
      cancelQuestion: 'Can I cancel my booking?',
      cancelAnswer:
        'Yes, until the pod starts. On a paid pod use Backout: the refund comes only if someone fills your spot, after a deduction. On a free pod use Cancel Spot.',
      friendQuestion: 'Can I bring a friend?',
      friendAnswer:
        'On a paid pod, choose more than one seat when you book: you cannot add seats to the same booking later. A free pod is one seat each, so your friend books their own.',
    },
    // What decides the order of each list (podOrderingSections in @duncit/utils). It must match the code that sorts them.
    podOrdering: {
      title: 'What you see first',
      intro: 'Every list has one main reason. Tap a list to see it.',
      // The bottom sheet behind the ⓘ beside a list's title (podOrderingQuick).
      quick: {
        whyPods: 'Why these pods first?',
        whyResults: 'Why these results first?',
        whyProducts: 'Why these products first?',
        cityTitle: 'Your city and filters',
        cityUpcoming: 'Only upcoming pods that match them',
        cityPast: 'Only past pods that match them',
        soonestTitle: 'Soonest first',
        soonestText: 'The pod that starts earliest is on top',
        latestTitle: 'Latest first',
        latestText: 'The pod that ran most recently is on top',
        adsTitle: 'Ads never jump the line',
        adsText: 'They are marked Sponsored, in their own places',
        weekTitle: 'Pods this week first',
        followersTitle: 'Then followers',
        tieTitle: 'When it is a tie',
        matchTitle: 'Matches your filters',
        nameTitle: 'A to Z',
        seeAll: 'See how every list works',
      },
      pods: 'Pods on Home and Happening nearby',
      podsMatch: 'We show upcoming pods that match your city, category and filters.',
      podsSoonest: 'The pod that starts soonest comes first. Happening nearby shows only the coming days.',
      podsSort: 'If you choose another sort on Home, such as price, we use your choice.',
      podsPrevious: 'Previous pods show the latest one first.',
      clubs: 'Clubs on Home',
      clubsName: 'Clubs are listed by name, from A to Z.',
      map: 'Discover nearby map',
      mapDistance: 'The pods closest to you come first.',
      mapTime: 'If two pods are equally close, the one that starts sooner comes first.',
      search: 'Search',
      searchWeek: 'Clubs with a pod in the next 7 days come before other clubs.',
      searchFollowers: 'In each group, clubs with more followers come first.',
      searchTie: 'If followers are equal, the club with the sooner pod comes first, then the one updated most recently.',
      explore: 'Explore',
      exploreDate: 'Pod videos are ordered by the date of the pod.',
      exploreTrending: 'Where you can choose Trending, likes count the most, then comments, then people who joined.',
      shop: 'Pod Shop',
      shopMatch: 'We show products that match your filters and can be delivered to your pincode. Products out of stock are hidden unless you ask for them.',
      shopName: 'Products are listed by name, from A to Z, unless you sort by price.',
      ads: 'Ads are always marked',
      adsApart: 'Paid ads are marked “Sponsored” and have their own places. Paying for an ad does not move a pod or product up these lists.',
    },
    home: {
      closeMenu: 'Close menu',
      seeAll: 'See all',
      morePods: '+{count} more',
      searchPods: 'Search pods…',
      noSearchResults: 'No pods match your search.',
      happeningNearbyTitle: 'Happening nearby',
      happeningNearbySubtitle: 'Curated events around you',
      happeningNearbyEmpty: 'No live pods around you right now.',
      // The rail between the two: a pod that has started but not finished. It
      // cannot be joined any more, so the rail says what it is rather than
      // inviting a booking.
      ongoingPodsTitle: 'Ongoing Pods',
      ongoingPodsSubtitle: 'Happening right now — you can still join',
      // Home's slim ticket for a pod that is on right now, and its section titles.
      liveNow: 'Live now',
      endsAt: 'Ends {time}',
      clubsNearYou: 'Clubs near you',
      // Under a club card's two pods, only when the club has more: says how many
      // and opens the club, which has them.
      clubMorePodsOne: '1 more pod',
      clubMorePodsMany: '{count} more pods',
      clubYouMayLike: 'A club you may like',
      doMore: 'Do more on Duncit',
      randomPodsTitle: 'More pods to try',
      previousPodsTitle: 'Previous Pods',
      previousPodsSubtitle: 'Pods that have already taken place',
      previousPodsEmpty: 'No previous pods to show yet.',
      // Home redesign (mock): greeting subtitle, labelled header actions,
      // super-category promo tiles, vibe heading fallbacks, host CTA, club rec.
      // Plurals ship as explicit One/Many pairs: the key-verification gate needs
      // every leaf rendered via a literal t('…'), which `.one/.other` siblings
      // resolved from a base key would fail.
      greetingSubtitle: 'Discover. Connect. Create memories.',
      // Line one of the two-tone home greeting; the admin tagline is line two.
      greetingHello: 'Hello, {name}!',
      actionSearch: 'Search',
      actionAlerts: 'Alerts',
      forYouSubtitle: 'Personalized for you',
      forPetSubtitle: 'Fun for your furry friend',
      vibeHeading: "What's your vibe today?",
      vibeSubheading: 'Explore experiences that match your mood.',
      vibeFilter: 'Filter',
      vibeAll: 'All',
      vibeAllOf: 'All {name}',
      spotsLeftOne: '1 spot left',
      spotsLeftMany: '{count} spots left',
      joiningNow: '{count} joining now',
      // A pod that is over: who actually turned up (scanned in), then its status.
      attendedCount: '{count} Attended',
      podCompleted: 'Completed',
      podsNearbyOne: '1 pod nearby',
      podsNearbyMany: '{count} pods nearby',
      hostCtaTitle: 'Host your own pod',
      // The Home host card's title in two parts: the second is drawn in the accent (italic).
      hostCtaLead: 'Host your own',
      hostCtaAccent: 'pod',
      hostCtaSubtitle: 'Create an event and bring your people together.',
      hostCtaButton: 'Create Pod',
      becomeHostCtaTitle: 'Become a host',
      becomeHostCtaSubtitle: 'Create your own pod and bring people together.',
      becomeHostCtaButton: 'Get started',
      joinClub: 'Join Club',
      joinedClub: 'Joined',
      membersOne: '1 Member',
      membersMany: '{count} Members',
      homeEmpty: 'No pods here yet. Pull to refresh or pick a different vibe.',
      // The rail of promo cards at the bottom of Home. The cards themselves
      // are admin content; only the heading over them is copy.
      somethingForYou: "We've got something for you",
      dateEarliestFirst: 'Date · Earliest first',
      dateLatestFirst: 'Date · Latest first',
      happeningNearby: 'Happening nearby',
      priceHighToLow: 'Price · High to Low',
      priceLowToHigh: 'Price · Low to High',
      resetLocation: 'Reset Location',
      // The Clubs tab when the selected locality has no active club (mWeb ClubsPage, native ClubsLocationEmpty).
      noClubsAtLocation: 'No Clubs operating at the selected location,',
      searchClubsByNameOrVibe: 'Search clubs by name or vibe…',
      seeAllLivePods: 'See all live pods',
      seeAllPreviousPods: 'See all previous pods',
      sortBy: 'Sort by',
      verifyYourEmail: 'Verify your email',
      when: 'When',
      addAnother: 'Add another',
      storyOptions: 'Story options',
    },
    // The Explore filter sheet — presets, sort, vibe, price and date chips plus
    // the sheet's own chrome. mWeb only: the native Explore tab is a reels feed
    // with no filter sheet, so rule 27 has no twin to pair here. The price chips
    // read mweb.podType.*, and the Vibe row's "All" chip reads mweb.home.vibeAll
    // — it is the same chip Home renders.
    explore: {
      filtersTitle: 'Filters',
      // The Explore reel's join bar on a pod that has already happened.
      thisPodIsExpired: 'This pod is expired',
      youCanStillViewThePodDetails: 'You can still view the pod details.',
      filtersSummary: '{activeCount} active - {resultCount} pods match',
      reset: 'Reset',
      showResults: 'Show {count} pods',
      quickPresets: 'Quick presets',
      presetAll: 'All',
      presetTonight: 'Tonight',
      presetTrending: 'Trending',
      presetNearMe: 'Near me',
      sortBy: 'Sort by',
      sortSoonest: 'Soonest',
      sortTrending: 'Trending',
      sortPriceLow: 'Price low',
      sortPriceHigh: 'Price high',
      vibe: 'Vibe',
      showLess: 'Show less',
      moreVibes: '+{count} more',
      price: 'Price',
      when: 'When',
      dateAnyTime: 'Any time',
      dateToday: 'Today',
      dateTomorrow: 'Tomorrow',
      dateThisWeek: 'This week',
      dateThisMonth: 'This month',
      likedBy: 'Liked by',
      more: 'More',
      moreActions: 'More actions',
      noPodsMatchTheseFilters: 'No pods match these filters.',
      open: 'Open',
      openFilters: 'Open filters',
      refreshFeed: 'Refresh feed',
      save: 'Save',
      verifiedClub: 'Verified club',
      openPodDetails: 'Open pod details',
      // Accessible names of the reel rail's icon buttons (the caption under
      // each is a count, not a name).
      join: 'Join',
      like: 'Like',
      comments: 'Comments',
      // The reel rail's sound toggle. A reel with no audio track keeps the
      // button, dimmed, and a tap on it shows noAudio.
      mute: 'Mute video',
      unmute: 'Unmute video',
      noAudio: 'This video has no audio',
    },
    // The bar offering the app. Shown only when the OS did not already hand
    // the link over — a verified App Link never reaches this code at all.
    openInApp: {
      title: 'Duncit is better in the app',
      subtitle: 'Open this page in the app, or get it free.',
      open: 'Open',
      getApp: 'Get app',
      dismiss: 'Dismiss',
    },
    // Live pod challenges (the universal challenge engine): the Pod Details
    // card, the full-screen arena, Host Studio's controls and the results in
    // Pod History. Shared by mWeb and the native app.
    challenge: {
      menuItem: 'Challenges',
      hostTitle: 'Challenges',
      arenaTitle: 'Live challenge',
      back: 'Back',
      cancel: 'Cancel',
      loading: 'Loading challenge…',
      loadError: 'This challenge could not be loaded. Check your connection and try again.',
      notAvailable: 'This challenge is not available.',
      liveChallenge: 'Live challenge',
      viewLive: 'View live challenge',
      viewResults: 'View full results',
      lastUpdated: 'Last updated {time}',
      leaderboard: 'Leaderboard',
      standings: 'Standings',
      noStandings: 'No scores yet.',
      rank: 'Rank {rank}',
      score: '{score} points',
      nowLeading: '{names} now leads',
      roundOf: 'Round {round} of {total}',
      round: 'Round',
      clockRunning: 'running',
      clockStopped: 'stopped',
      completed: 'Completed',
      winner: 'Winner: {names} ({score})',
      winnersTie: 'Joint winners: {names} ({score})',
      winnerAnnouncement: '{names} wins!',
      placed: '#{rank} {name}',
      publishedOn: 'Results published {date}',
      corrected: 'Corrected',
      resultsPending: 'The challenge has ended. Results will appear here once the host publishes them.',
      showLeaderboard: 'Show leaderboard',
      hideLeaderboard: 'Hide leaderboard',
      share: 'Share',
      linkCopied: 'Link copied',
      linkCopyFailed: 'The link could not be copied. Try again.',
      tvMode: 'TV / projector view',
      exitTv: 'Exit TV view',
      fullscreen: 'Full screen',
      exitFullscreen: 'Exit full screen',
      votingClosed: '{label}: voting is closed right now.',
      voteFor: 'Vote for {name}',
      votedFor: 'Voted for {name}',
      ballotSaved: 'Your vote is in.',
      judgeCompetitor: 'Competitor',
      criterionOutOf: '{label} (out of {max})',
      submitScores: 'Submit scores',
      judgeSaved: 'Scores saved.',
      newChallenge: 'Add a challenge',
      addChallenge: 'Add challenge',
      nameHint: 'Optional — the template name is used if left empty.',
      created: 'Challenge added.',
      notEnabled: 'Challenges are not enabled for this pod’s category.',
      noTemplates: 'No challenge templates are available for this pod’s category yet.',
      required: 'This activity requires a challenge — add one before the pod starts.',
      noChallengesYet: 'No challenges on this pod yet.',
      eligibilityWarning:
        'This pod’s category no longer allows some of this challenge’s tools. It keeps working as configured; new challenges follow the current settings.',
      rosterButton: 'Roster ({count})',
      rosterTitle: 'Roster',
      competitors: 'Competitors',
      teams: 'Teams',
      players: 'Players',
      addCompetitor: 'Add competitor',
      addFromAttendees: 'Add from attendees',
      addPlayer: 'Add player',
      remove: 'Remove {name}',
      notLinked: 'Not linked',
      judges: 'Judges',
      judgesHint: 'Judges must be confirmed attendees or hosts of this pod.',
      saveRoster: 'Save roster',
      settings: 'Settings',
      liveControls: 'Live controls',
      pauseBeforeOff: 'Pause or end the challenge before turning it off.',
      clockStart: 'Start clock',
      clockStop: 'Stop clock',
      clockReset: 'Reset clock',
      votingOpen: 'voting open',
      votingClosedShort: 'voting closed',
      openVoting: 'Open voting',
      closeVoting: 'Close voting',
      record: 'Record',
      addPoints: 'Add {points} for {name}',
      scoreLog: 'Score log',
      noScores: 'No scores recorded yet.',
      logEntry: '{name} · {tool} · {value}',
      removed: 'Removed: {reason}',
      removeScore: 'Remove score',
      removeScoreTitle: 'Remove this score?',
      removeScoreBody: 'The score is taken off the board. It stays in the audit trail.',
      removeScoreCorrection: 'The challenge has ended, so this is a correction: say why it is being removed.',
      reviewBeforePublish: 'Check the final standings. Once published, the result is locked and shared with attendees.',
      finalizePublish: 'Finalize & publish result',
      publish: 'Publish',
      publishTitle: 'Publish the final result?',
      publishBody: 'The result of “{name}” will be locked and shown on Pod Details and Pod History.',
      previousRound: 'Previous round',
      nextRound: 'Next round',
      removeRow: 'Remove',
      notifications: 'Notifications',
      sendLiveNow: 'Send live link now',
      sendResultNow: 'Send result link now',
      resendFailed: 'Resend failed WhatsApp',
      noticeSent: 'Sent to {count} attendee(s).',
      noticeNobody: 'Everyone has already been sent this.',
      noNotices: 'Nothing has been sent yet.',
      noticeHistory: 'Notification history',
      noticeLive: 'Live link · {count} attendee(s)',
      noticeResult: 'Result link · {count} attendee(s)',
      noticeChannels: 'WhatsApp {whatsapp} · Email {email} · {time}',
      publishCorrection: 'Publish a corrected result',
      correctionBody: 'A correction publishes a new version of the result. Say what changed and why.',
      // The tools a challenge runs rather than scores by hand: poll, quiz,
      // buzzer, random picker, checklist, checkpoint and submissions.
      tools: {
        competitorsOnly: 'Only competitors in this challenge can take part here. Ask the host to add you to the roster.',
        place: '{place}. {name}',
        pollTally: '{percent}% · {votes}',
        quizWaiting: 'The host has not opened a question yet.',
        quizAnswered: 'Your answer is locked in.',
        quizClosed: 'Answers are closed for this question.',
        quizDesk: 'Answer: {answer} · {count} answered',
        quizOpen: 'Open question',
        quizClose: 'Close answers',
        buzz: 'Buzz!',
        buzzed: 'You buzzed.',
        buzzArmed: 'The buzzer is armed. Be first!',
        buzzWaiting: 'The buzzer is not armed.',
        buzzOrder: 'Buzz order',
        buzzNobody: 'Nobody has buzzed yet.',
        buzzFirst: '{name} buzzed first',
        buzzerArm: 'Arm buzzer',
        buzzerNext: 'Next buzz round',
        buzzerDisarm: 'Disarm',
        pick: 'Pick someone',
        pickReset: 'Reset picks',
        pickLatest: 'Picked: {name}',
        pickNone: 'Nobody has been picked yet.',
        pickEarlier: 'Earlier picks',
        itemsProgress: '{name}: {done} of {total} done',
        itemsMine: 'Your progress',
        itemDone: 'Done',
        itemPending: 'Not done yet',
        checkpointHint: 'Scan the QR code at each checkpoint with your phone camera to check in.',
        checkpointReached: 'You are checked in at this checkpoint.',
        checkpointInvalid: 'This checkpoint link is not valid.',
        checkpointNeedCompetitor:
          'Sign in as a competitor in this challenge to check in at this checkpoint. If you are signed in, ask the host to add you to the roster.',
        checkpointQr: 'Checkpoint QR codes',
        checkpointQrHint: 'Show or print each code at its checkpoint. Competitors scan it with their phone camera to check in.',
        qrAlt: 'QR code for {label}',
        copyLink: 'Copy link',
        submissions: 'Submissions',
        noSubmissions: 'No submissions yet.',
        entryBy: 'Submission by {name}',
        removeEntry: 'Remove the submission by {name}',
        removeEntryTitle: 'Remove this submission?',
        removeEntryBody: 'The submission by {name} is taken out of the gallery. They can submit again while entries are open.',
        entryRemoved: 'Submission removed.',
        submitted: 'Submission saved.',
        chooseFile: 'Choose a file',
        replaceFile: 'Choose another file',
        fileChosen: 'Selected: {name}',
        caption: 'Caption',
        submit: 'Submit entry',
        submitReplace: 'Replace my entry',
        uploading: 'Uploading…',
        chooseMedia: 'Choose a photo or video',
        chooseAudio: 'Choose an audio file',
        playVideo: 'Play the video by {name}',
        playAudio: 'Play the audio by {name}',
        errors: {
          photoAccess: 'Allow photo access to choose a file to submit.',
          file: 'Choose a file to submit.',
          fileType: 'This challenge does not take that kind of file.',
          caption: 'Keep the caption under {max} characters.',
        },
      },
      status: {
        DRAFT: 'Draft',
        SCHEDULED: 'Scheduled',
        LIVE: 'Live',
        PAUSED: 'Paused',
        COMPLETED: 'Completed',
        CANCELLED: 'Cancelled',
        ARCHIVED: 'Archived',
      },
      actions: {
        SCHEDULE: 'Schedule',
        UNSCHEDULE: 'Back to draft',
        START: 'Start',
        PAUSE: 'Pause',
        RESUME: 'Resume',
        COMPLETE: 'End challenge',
        CANCEL: 'Cancel challenge',
        ARCHIVE: 'Archive',
      },
      confirm: {
        COMPLETE: { title: 'End this challenge?', body: 'Scoring and voting for “{name}” stop. You can then publish the result.' },
        CANCEL: { title: 'Cancel this challenge?', body: '“{name}” stops and no result will be published. This cannot be undone.' },
        ARCHIVE: { title: 'Archive this challenge?', body: '“{name}” moves to the archive. Its published result stays in Pod History.' },
      },
      toggles: {
        enabled: 'Challenge on',
        show_on_pod_details: 'Show on Pod Details',
        audience_interaction_enabled: 'Let attendees vote and take part',
        auto_whatsapp: 'Send WhatsApp links automatically',
        auto_email: 'Send email links automatically',
      },
      fields: {
        name: 'Name',
        attendee: 'Linked attendee',
        team: 'Team',
        template: 'Challenge template',
        challengeName: 'Challenge name',
        reason: 'Reason',
      },
      errors: {
        name: 'Enter a name of up to 60 characters.',
        noCompetitors: 'Add at least one competitor.',
        team: 'Choose a team.',
        template: 'Choose a challenge template.',
        challengeName: 'Keep the name under 80 characters.',
        pickCompetitor: 'Choose a competitor.',
        mark: 'Enter a mark from 0 to {max}.',
        reason: 'Give a short reason (at least 3 characters).',
        reasonLong: 'Keep the reason under 300 characters.',
      },
    },
    // The booking document. One file: the ticket, then the invoice for what
    // paid for it — a free pod has no payment, so that one is the ticket alone
    // and its button says so.
    ticket: {
      download: 'Ticket & invoice',
      downloadTicketOnly: 'Ticket',
      downloading: 'Downloading…',
    },
    // The booking deep link (`/booking/:bookingId`) — the receipt email's
    // "View Booking" target. It resolves the booking and forwards to its pod,
    // so the only copy is the screen title and what it says when it cannot.
    booking: {
      // Native only — the mWeb page forwards with no heading of its own.
      title: 'Your Booking',
      notFound: 'This booking could not be found.',
      // mWeb only — native forwards to the pod screen either way.
      podUnavailable: 'This pod is no longer available to view.',
    },
    nav: {
      home: 'Home',
      explore: 'Explore',
      clubs: 'Clubs',
      // The bottom bar's last two. Chats and Following moved into the account
      // menu, where they sit beside the other personal destinations; the bar
      // now carries the two places a visitor GOES — spaces to meet, and the
      // basket they are carrying.
      venues: 'Venues',
      cart: 'Cart',
      // Still rendered — as the first two tiles of the account menu's grid.
      chats: 'Chats',
      following: 'Following',
    },
    shop: {
      title: 'Pod Shop',
      emptyState: 'No products match your filters.',
      featured: 'Featured Products',
      outOfStock: 'Out of stock',
      includeOutOfStock: 'Include out of stock',
      searchPlaceholder: 'Search products or brands…',
      bestPrices: 'Best Prices',
      greatDeals: 'Great Deals',
      hassleFree: 'Hassle Free',
      qualityProducts: 'Quality Products',
      rating: 'Rating',
      safeDelivery: 'Safe Delivery',
      searchProducts: 'Search products',
      trustedPods: 'Trusted Pods',
      subCategory: 'Sub-category',
      // The sort choices in the filter panel — the same three on mWeb and native.
      sortName: 'Name (A–Z)',
      sortPriceAsc: 'Price: low to high',
      sortPriceDesc: 'Price: high to low',
      // The Pod Shop screens (mWeb + native).
      searchHint: 'Search products or brands',
      clearSearch: 'Clear search',
      sortButton: 'Sort',
      sortBy: 'Sort by',
      sortNameAz: 'Name, A to Z',
      sortLowHigh: 'Price, low to high',
      sortHighLow: 'Price, high to low',
      sortShortLow: 'Price: low',
      sortShortHigh: 'Price: high',
      filterButton: 'Filter',
      filtersTitle: 'Filters',
      closeFilters: 'Close filters',
      clearAll: 'Clear all',
      availability: 'Availability',
      ratingUp: '{stars}★ and up',
      productCount: '{count} products',
      productCountOne: '1 product',
      resultCount: '{count} results',
      resultCountOne: '1 result',
      showProducts: 'Show {count} products',
      showProductsOne: 'Show 1 product',
      removeFilter: 'Remove filter {name}',
      openCart: 'Open cart, {count} items',
      // View only until ordering opens (Finance > GST & tax).
      inStockOnly: 'In stock only',
      pickCategoryFirst: 'Choose a category first.',
      comingSoon: 'Coming soon',
      comingSoonNote: 'Ordering opens soon. You can look around for now.',
      loadError: 'Could not load the shop. Please try again.',
      retry: 'Try again',
      // Quick-add from the browse grid (the + on a product card).
      quickAddFailed: 'Could not add this to your cart. Please try again.',
      quickAddUnavailable: 'No pod stocks this product right now.',
      quickAddMaxReached: 'You already have all the available stock of this product in your cart.',
      // The "Deliver to" pill that replaces the city pill in the header on the
      // Pod Shop, and the address-book list it opens (mWeb + native).
      changeDeliveryAddress: 'Change delivery address',
      deliveryTitle: 'Where should we deliver?',
      addDeliveryAddress: 'Add a delivery address',
      noSavedAddresses: 'No saved addresses yet. Add one and your orders will ship there.',
      manageAddresses: 'Manage addresses',
      addressesLoadError: 'Could not load your addresses.',
    },
    // The pod-type words, shared wherever a pod is labelled or filtered by
    // whether it charges: the Home and Explore price chips, the Create Pod
    // option list, the Host Studio row chip and podTypeLabel. One set rather
    // than a copy per screen. (Step 4's PodTypeCards still read the older
    // mweb.createPod.podTypeFree/podTypePaid pair.)
    podType: {
      all: 'All',
      free: 'Free',
      paid: 'Paid',
    },
    // The dialog that opens over a pod, club or venue reached from a link whose
    // city is not the one the viewer is browsing. Both surfaces render the same
    // sentences (rule 27); {current} and {target} are the two places as their
    // header names them ('Mumbai · Bandra'), the buttons carry the city alone.
    locationAsk: {
      title: 'See what’s happening near you',
      body: 'Your location shows pods, clubs and venues around you. You can change it any time.',
      allow: 'Allow location access',
      manual: 'Choose my city myself',
    },
    locationMismatch: {
      title: 'This link is for a different location',
      introPod:
        'The pod you are opening is in {target}, but your Duncit location is currently set to {current}.',
      introClub:
        'The club you are opening is in {target}, but your Duncit location is currently set to {current}.',
      introVenue:
        'The venue you are opening is in {target}, but your Duncit location is currently set to {current}.',
      currentLocation: 'Your current location',
      linkLocation: 'Location of this link',
      hint: 'Switch to {target} to browse the pods, clubs and venues there. You can change your location again at any time from the header.',
      switchButton: 'Switch to {target}',
      keepButton: 'Continue in {current}',
    },
    // The pod page: hero, overview, schedule, the accordion stack, the booking
    // bar in every state it has, the backout/keep-spot dialogs and the comments
    // sheet. mWeb and the native app render the SAME journey (rule 27), so a key
    // here is used by BOTH surfaces unless its comment says which surface
    // renders it.
    //
    // Plurals ship as explicit One/Many pairs: the key-verification gate needs
    // every leaf rendered via a literal t('…'), which the translator's
    // `.one/.other` siblings would fail.
    hostVenue: {
      title: 'External venue, chosen by the host',
      body: 'This venue is chosen and managed by the host. Duncit does not own or manage it. The host looks after venue arrangements and any cancellation caused by the venue. You still pay through Duncit, and Duncit’s refund and cancellation policy applies to your booking.',
      photos: 'Photos added by the host',
      photoAlt: 'Photo of {name}',
      statusPending: 'With Duncit for review',
      statusRejected: 'Venue not approved',
      pendingHeader: 'Venue review',
      pendingTitle: 'Sent to Duncit for review',
      pendingBody: 'Duncit is checking the venue. Your pod goes on sale once it is approved.',
      rejectedTitle: 'Duncit did not approve this venue',
      rejectedBody: 'Fix this venue, pick another one, or use a Duncit venue. Then send it again.',
      rejectedCaption: 'Fix the venue or pick another, then resend',
      toastAction: 'Fix and resend',
      fixAndResend: 'Fix venue and resend',
      useDuncit: 'Use a Duncit venue instead',
      useDuncitHint: 'Pick a Duncit venue, a time and your price.',
      closedTitle: 'This pod is closed',
      closedBody: 'Its date passed before the venue was approved, so nothing was sold. Create it again with a new date.',
      reason: 'Reason: {reason}',
      approvedTitle: 'The venue is approved',
      approvedBody: 'Your pod is on sale.',
      fix: 'Fix venue details',
      send: 'Send for review',
      sendFailed: 'Could not send the venue. Please try again.',
    },
    podDetails: {
      shopClosed: 'The shop is currently closed.',
      spotFilled: 'Spot filled',
      spotFilledBy: 'Spot filled by {name}',
      formerAttendee: 'Former attendee',
      newAttendee: 'A new attendee',
      // One booking can cover several people. The list still shows one face per
      // person — the group size is a label beside their name, never extra
      // avatars, or the same booking gets counted twice on screen.
      otherMembersOne: '+1 other member',
      otherMembersMany: '+{count} other members',
      // Page chrome. A pod that cannot be shown says so the same way on both
      // surfaces — the reader cannot act on the difference between "missing"
      // and "unavailable".
      notFound: 'Pod not found.',
      contactSupport: 'Contact support about this pod',
      close: 'Close',
      cancel: 'Cancel',
      delete: 'Delete',
      // The share sheet's title when the pod has none of its own.
      duncitPod: 'Duncit Pod',
      // The hero. mWeb only — the native hero buttons carry testIDs rather than
      // accessible names, and its carousel pages by swipe instead of arrows.
      back: 'Back',
      save: 'Save',
      saved: 'Saved',
      share: 'Share',
      previousImage: 'Previous',
      nextImage: 'Next',
      // Native only — tapping a hero image opens the full-screen viewer.
      viewImage: 'View image',
      // The overview card.
      hostedBy: 'Hosted by {names}',
      // Both twins — posting a status (a photo or clip added to the pod's
      // gallery) is shown only to the pod's own hosts, never to anyone else.
      addStatus: 'Add status',
      addStatusOnlyYou: 'Only visible to you',
      addStatusInfoLabel: 'About adding a status',
      addStatusInfoBody:
        "Only this pod's host can see this option. Photos and videos you add appear in the pod's gallery for everyone who opens the pod.",
      addStatusUploading: 'Adding status…',
      addStatusFailed: 'Could not add status.',
      addStatusPhotoAccess: 'Photo access is needed to add a status.',
      free: 'Free',
      virtual: 'Virtual',
      physical: 'Physical',
      // The countdown chip. The number is the pod's own, only the words are copy.
      podExpired: 'Pod expired',
      // Started but not over: it can still be joined.
      podOngoing: 'Pod ongoing',
      daysRemaining: '{days} days remaining',
      hoursRemaining: '{hours} hours remaining',
      startingSoon: 'Starting soon',
      peopleIn: 'People in',
      spotsLeft: 'Spots left',
      spotsLeftCount: '{count} spots left',
      // A pod that is over: one stat instead of People in / Spots left. "Joined",
      // never "attended" — these are booked seats, not check-ins.
      joinedStat: 'Joined',
      joinedOfCapacity: '{count} of {total}',
      // Pod Shop and Pod Rent on a pod that is over: a read-only listing.
      whatWasOnOffer: 'What was on offer',
      // Time & venue.
      timeAndVenue: 'Time & Venue',
      when: 'When',
      meeting: 'Meeting',
      // Stands in for a meeting platform we have no name for.
      online: 'Online',
      joinMeeting: 'Join meeting',
      joiningMeeting: 'Opening…',
      joinMeetingFailed: 'Could not open the meeting link',
      meetingLinkAfterJoin: 'Meeting link will be visible after joining this pod.',
      where: 'Where',
      venueDetails: 'Venue details',
      // Native's pod page and both twins' pod-pending summary — mWeb's own pod
      // page formats the schedule through the browser's locale formatter,
      // which has an em dash for a missing date.
      datePending: 'Date pending',
      // mWeb only — the native map is a plain embed with no chrome of its own.
      mapPreview: 'Map preview',
      openInMaps: 'Open in Maps',
      locationMap: 'Pod location map',
      // The accordion stack.
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      // mWeb only — its buttons are icon+text and name themselves more fully.
      expandAllSections: 'Expand all sections',
      collapseAllSections: 'Collapse all sections',
      sectionAbout: 'About this pod',
      sectionClub: 'Club details',
      sectionClubAdmins: 'Club Admin Details',
      sectionOffers: 'What this pod offers',
      sectionHosts: 'Hosts',
      sectionAttendees: 'Attendees',
      sectionPerks: 'Available perks',
      sectionPayment: 'Payment details',
      sectionTerms: 'Payment terms',
      sectionCharges: 'Place charges',
      aboutEmpty: 'No description provided.',
      offersEmpty: 'Details coming soon.',
      perksEmpty: 'No additional perks listed.',
      // mWeb only — it truncates a long description behind a Read more toggle
      // and gives the pod's extra info a heading of its own.
      // A host's row, and the ticket's fold-out map.
      view: 'View',
      map: 'Map',
      readMore: 'Read more',
      showLess: 'Show less',
      whatToExpect: 'What to expect',
      // Club.
      viewClub: 'View club',
      // mWeb only — native falls back to the View club action instead.
      clubUnavailable: 'Club details unavailable.',
      // Club admins. The rows themselves reuse `common.contactTheClubAdmin` and
      // the podPending contact labels — the same card the club page and the
      // host's waiting page already render, so only the empty state is new.
      clubAdminsEmpty: 'No club admins listed for this club.',
      // Hosts.
      host: 'Host',
      hostsEmpty: 'No hosts assigned.',
      // Native only — mWeb's host rows are named by the text inside them.
      viewProfileOf: "View {name}'s profile",
      // Attendees. The whole line is one key: word order around the two numbers
      // is not the same in every language.
      attendeesGoing: '{count} / {total} going',
      attendeesGoingNoTotal: '{count} going',
      // No longer rendered: the number is booked seats, not check-ins. Kept
      // because older app builds still read them.
      attendeesAttended: '{count} / {total} attended',
      attendeesAttendedNoTotal: '{count} attended',
      attendeesJoined: '{count} / {total} joined',
      attendeesJoinedNoTotal: '{count} joined',
      beFirstToJoin: 'Be the first to join!',
      nobodyJoined: 'Nobody joined this pod.',
      viewAll: 'View all',
      viewAllAttendees: 'View all attendees',
      attendeesCount: 'Attendees ({count})',
      noAttendeesYet: 'No attendees yet.',
      attendee: 'Attendee',
      viewProfile: 'View profile',
      closeAttendees: 'Close attendees',
      // Payment details. The tax line reuses `checkout.gst` — it is the same
      // sentence about the same tax, and a second copy would drift.
      freeToJoin: 'This pod is free to join. No payment required.',
      pricePerSeat: 'Price per seat',
      inclusiveOfGst: 'Price is inclusive of GST.',
      // mWeb only — the native charges section only renders when there are any.
      noVenueCharges: 'No additional venue charges listed.',
      // A charge the host marked as one every guest pays, or one paid only if used.
      chargeMandatory: 'Every guest must pay this',
      chargeOptional: 'Pay only if you use it',
      // The price on a card, the pod page and the booking bar when every guest
      // also pays something at the venue. A free pod shows the first form.
      payAtVenue: '{amount} at venue',
      pricePlusAtVenue: '{price} + {amount} at venue',
      freeToJoinPayAtVenue: 'Joining on Duncit is free. Every guest pays {amount} at the venue.',
      plusPayAtVenue: 'Every guest also pays {amount} at the venue. It is not part of the payment on Duncit.',
      // Asked before Join / Book on a pod that lists place charges. They are
      // paid to the venue at the venue, and Duncit plays no part in them:
      // that is the one thing this copy has to make unmistakable.
      placeChargesConfirmTitle: 'This pod has place charges',
      placeChargesConfirmIntro: 'These charges are paid directly to the venue, at the venue.',
      placeChargesConfirmNoRole:
        'Duncit does not collect these charges and has no role in them. They are not part of any payment you make on Duncit.',
      placeChargesTotal: 'Total place charges',
      placeChargesConfirmAccept: "I'm OK, continue",
      placeChargesWrongPrompt: 'Charges look wrong or not relevant?',
      placeChargesReport: 'Report to support',
      placeChargesReporting: 'Reporting…',
      placeChargesReported: 'Ticket {ticketNo} raised. Our support team will check these charges.',
      placeChargesReportFailed: 'Could not raise the ticket. Please try again.',
      // The booking bar — host state.
      goToDashboard: 'Go to Dashboard',
      // Native only — its bar pairs every CTA with a caption on the left.
      // Once the pod's own time has passed, the caption switches to past
      // tense — the same rule the member side already follows below.
      youreHosting: "You're hosting",
      youHosted: 'You hosted',
      yourPod: 'Your Pod',
      // Closed state: only once the pod's end time has passed.
      bookingClosed: 'This pod has already taken place — booking is closed.',
      // No longer rendered: a running pod can be joined now. Kept because
      // installed app builds still show it.
      bookingClosedOngoing: 'This pod is happening right now — joining is closed.',
      // Asked before joining or booking a pod that has already started.
      ongoingJoinTitle: 'This pod is already ongoing',
      ongoingJoinBody: 'This pod has already started. Do you still want to join?',
      ongoingJoinConfirm: 'Yes, join',
      // Backout-in-process state.
      backoutLocked:
        'A replacement has been confirmed — this Backout request can no longer be cancelled. Your refund will be processed as per the backout policy.',
      backoutInProcess: 'Backout in process',
      // mWeb only — it leads its alert with the state as a bold sentence.
      backoutInProcessLead: 'Backout in process.',
      backoutSearchingNote:
        'We are searching for a replacement — you will get the refund only if someone fills your spot.',
      // Native only — the caption above its badge.
      searchingForReplacement: 'Searching for a replacement',
      keepMySpot: 'Keep My Spot',
      // mWeb only — the native bar has no room for a footnote.
      changedYourMind:
        'Changed your mind? Keep your spot to stop the replacement search and restore your booking.',
      // Partial backout. The member is still going with fewer seats, so they
      // are never in "Backout in process" — the seats they gave back are the
      // only thing on sale, and this is the only way to take them back.
      releasedSeatsOne: 'You released 1 seat — we are finding someone to fill it.',
      releasedSeatsMany: 'You released {count} seats — we are finding someone to fill them.',
      takeSeatsBack: 'Take Seats Back',
      // Member state. mWeb states the membership as a disabled button; native
      // pairs a caption with a badge, so each names what it actually shows.
      joined: 'Joined',
      visited: 'Visited',
      youreGoing: "You're going",
      youWent: 'You went',
      podBooked: 'Pod Booked',
      podVisited: 'Pod Visited',
      backout: 'Backout',
      // Native only — its Backout control is a pressable stack.
      backoutFromPod: 'Backout from pod',
      // mWeb only — native has no room for the note under its bar.
      backoutNote:
        'Backing out releases your seat — you will get the refund only if someone fills your spot ({pct}% deduction applies on paid pods).',
      alreadyTakenPlace: 'This pod has already taken place.',
      backoutMaxed: 'You have reached the maximum number of Backout attempts allowed for this Pod.',
      // A FREE pod has no backout and no refund — "Cancel Spot" is its only way
      // out, and the member may join again any number of times.
      cancelSpot: 'Cancel Spot',
      cancelSpotTitle: 'Cancel your spot?',
      cancelSpotBody:
        'Your spot will be released for someone else. This pod is free, so you can join again any time while it is open.',
      cancelSpotConfirm: 'Cancel My Spot',
      cancellingSpot: 'Cancelling…',
      keepSpot: 'Keep Spot',
      spotCancelledSnack: 'Your spot is cancelled. You can join again any time while the pod is open.',
      cancelSpotCheckedIn:
        'You have already been checked in at this pod, so your spot can no longer be cancelled.',
      cancelSpotStarted: 'This pod has already started, so your spot can no longer be cancelled.',
      cancelSpotNotMember: 'You do not have a spot in this pod to cancel.',
      cancelSpotFailed: 'We could not cancel your spot. Please try again.',
      // The cap on cancelling a free pod's spot (Admin > Pod Settings), worded
      // by freeSpotCancelHint in @duncit/utils for both apps.
      cancelSpotRemaining: 'You can cancel your spot on this pod {left} more times.',
      cancelSpotLastOne:
        'You can cancel your spot on this pod one more time. If you join again after that, the spot cannot be cancelled.',
      cancelSpotLimitReached:
        'You have cancelled your spot on this pod the maximum number of times allowed, so it can no longer be cancelled.',
      // NOT_FREE_POD: the spot is on a paid pod, which is left through Backout.
      cancelSpotPaidPod: 'Only a free pod’s spot can be cancelled. Use Backout to leave a paid pod.',
      // mWeb only — refilling your own released seat by referral is a web flow;
      // the native bar has no backed-out state.
      backedOutRefundLead: 'You have backed out. Refund status:',
      referFriend:
        'Refer a friend to refill your spot — your refund is initiated once your spot is filled.',
      copyReferralLink: 'Copy referral link',
      // Book state.
      podIsFull: 'Pod is full',
      // The two surfaces size this button very differently — mWeb's is full
      // width and prices the booking, native's sits beside a price column — so
      // each says what fits rather than sharing a label that would overflow.
      joinFreePod: 'Join free pod',
      bookAndPay: 'Book & Pay {amount}',
      join: 'Join',
      bookNow: 'Book now',
      // Native only — its CTA is a pressable stack and needs its own name.
      joinPod: 'Join pod',
      bookPod: 'Book pod',
      entry: 'Entry',
      price: 'Price',
      // The seat picker — a stepper on both surfaces, so it names the group
      // rather than a field, and the two buttons.
      numberOfSeats: 'Number of seats',
      oneSeatFewer: 'One seat fewer',
      oneSeatMore: 'One seat more',
      // Native only — mWeb joins a free pod through the same snackbar as the
      // rest of its actions.
      couldNotJoin: 'Could not join this pod.',
      // The social bar. The count sits inside the label, so the whole label is
      // one key rather than a word plus a separator.
      likeCount: 'Like · {count}',
      likedCount: 'Liked · {count}',
      commentCount: 'Comment · {count}',
      // The comments sheet.
      comments: 'Comments',
      commentsEmpty: 'No comments yet. Be the first to comment.',
      addComment: 'Add a comment…',
      signInToComment: 'Sign in to comment',
      // Native only — its input is unlabelled on screen.
      comment: 'Comment',
      sendComment: 'Send comment',
      openProfile: 'Open profile',
      likeComment: 'Like comment',
      // mWeb only — native deletes a comment by long-pressing it.
      deleteComment: 'Delete comment',
      openProfileOf: 'Open {name} profile',
      anon: 'Anon',
      deleteCommentTitle: 'Delete comment?',
      deleteCommentBody: 'This comment will be permanently removed.',
      // The backout dialog, shared by the pod page and Pod History.
      backoutTitle: 'Backout from Pod?',
      backoutRefundOnlyIfFilled: 'You will get the refund only if someone fills your spot.',
      seatsToRelease: 'Seats to release',
      // mWeb only — its release count is a select, native's a stepper.
      seatsOfHeld: '{count} of {held}',
      keepSeatsOne: 'You keep 1 seat and stay in this pod.',
      keepSeatsMany: 'You keep {count} seats and stay in this pod.',
      releasingAll: 'Releasing your whole booking — you leave the pod.',
      refundEstimateOne:
        'If the refund is done, you will get {amount} for 1 seat (after the {pct}% backout deduction).',
      refundEstimateMany:
        'If the refund is done, you will get {amount} for {count} seats (after the {pct}% backout deduction).',
      backingOut: 'Backing out…',
      confirmBackout: 'Confirm Backout',
      backoutTerms: 'Backout Terms & Conditions',
      // mWeb only — its link sits inside a sentence, so the lead-in is its own
      // part rather than markup inside one template.
      readTheFull: 'Read the full',
      // Native only — it renders the policy text itself and links out in full.
      readFullBackoutTerms: 'Read the full Backout Terms & Conditions',
      reviewBackoutTerms: 'Review the backout terms before confirming.',
      viewBackoutTerms: 'View backout terms',
      // The keep-my-spot dialog.
      changeOfPlans: 'Change of plans?',
      keepSpotBody:
        'Do you want us to stop searching for a replacement and keep this spot for you? (NOTE: If you wish you Backout from the Pod again, you can only do it for up to {count} more times)',
      restoring: 'Restoring…',
      // mWeb only — it reports every action through one snackbar; native
      // re-renders the bar instead.
      joinedViaReferral: 'Joined via referral',
      linkCopied: 'Link copied',
      referralLinkCopied: 'Referral link copied',
      backoutStarted: 'Backout in process — your seat is now open for booking.',
      bookingRestored: 'Your booking is restored.',
      // Zod messages. mWeb only — the native composer sends whatever is typed
      // and lets the server refuse it.
      validation: {
        commentRequired: 'Required',
        commentMax: 'Max 1000 chars',
      },
      couldNotUploadTheImage: 'Could not upload the image.',
      // A pod-shop row: how many of the product can still be bought.
      shopAvailable: 'Available {count}',
      review: 'Review',
    },
    // The "Did you know?" loader a slow list shows instead of a bare spinner
    // (Pod History first). Both apps render it; the order and the rotation
    // live in @duncit/utils `loading-tips`.
    loadingTips: {
      title: 'Did you know?',
      tipPodTimeline: 'Tap any pod you joined to see its refund status and full timeline.',
      tipFollowClubs: 'Follow a club to catch its new pods and stories first.',
      tipSearchInterests: 'Search lets you discover experiences by interest.',
      tipRatePods: 'Rating a pod after it ends helps hosts make the next one even better.',
      tipSharePods: 'Share a pod with friends so you can join it together.',
      tipChangeCity: 'Tap the location in the header to explore pods in another area.',
    },
    // The live bar at the foot of Home and what each card opens: one card per
    // part the member plays in something that is on now. Used by BOTH surfaces.
    liveRoles: {
      hostLabel: 'You are hosting now',
      venueLabel: 'Live at your venue',
      clubAdminLabel: 'Live in your club',
      ticketLabel: 'Your ticket',
      barLabel: 'Live now',
      eventCount: '{count} events',
      presentShort: '{present}/{total}',
      presentCount: '{present} of {total} present',
      arrived: 'Arrived',
      guests: 'Guests',
      guestList: 'Guest list',
      noGuests: 'No one has booked yet.',
      host: 'Host',
      venue: 'Venue',
      clubAdmin: 'Club admin',
      call: 'Call',
      raiseTicket: 'Raise support ticket',
      allEvents: 'All events',
      directions: 'Directions',
      needHelp: 'Need help?',
      viewInHistory: 'View in Pod History',
      nameNote: 'The host and venue can see your name for this pod.',
      checkedIn: 'You are checked in',
      showAtDoor: 'Show this QR at the door.',
      qrLabel: 'Ticket QR code {code}',
      ticketFailed: 'Your ticket could not be loaded.',
      noTicket: 'There is no ticket for this pod on your account.',
      retry: 'Try again',
      hostingNow: "You're hosting",
      clubsLive: 'Live in your clubs',
      attendanceLine: 'Take attendance · {present} of {total} in',
      eventsRunning: '{count} events running',
      eventsNowTitle: '{count} events running now',
      guestTotal: '{count} guests',
      guestOne: '1 guest',
      venueCount: '{count} venues',
      open: 'Open',
      view: 'View',
      startsInHours: 'Starts in {hours} h {minutes} min',
      startsInMinutes: 'Starts in {minutes} min',
      homeBack: 'Home',
      yourClubs: 'Your clubs',
      arrivedOf: '{present} of {total} arrived',
      endsAt: 'ends {time}',
      guestsArrived: 'guests · {count} arrived',
      ofGuestsArrived: 'of {total} guests arrived',
      moreGuests: '+ {count} more',
      hostNamed: 'Host: {name}',
      ofPresent: 'of {total} present',
    },
    // Pod History — the pods the viewer has joined, and everything one booking
    // can still be told or asked. mWeb and the native app render the SAME
    // journey (rule 27), so a key here is used by BOTH surfaces unless its
    // comment says which surface renders it.
    podHistory: {
      // The list page.
      tabs: {
        ALL: 'All {count}',
        UPCOMING: 'Upcoming {count}',
        VISITED: 'Visited {count}',
        BACKED_OUT: 'Backed out {count}',
      },
      tabsAria: 'Which bookings to show',
      nextUp: 'Next up',
      upcomingHeading: 'Upcoming',
      today: 'Today',
      tomorrow: 'Tomorrow',
      inDays: 'In {count} days',
      viewTicket: 'View ticket',
      bookingTitle: 'Your booking',
      dateLabel: 'Date',
      timeLabel: 'Time',
      seatsLabel: 'Seats',
      paidLabel: 'Paid',
      priceLabel: 'Price',
      mapLink: 'Map',
      showAtVenue: 'Show this at the venue',
      ticketForOne: 'Ticket for 1 seat',
      ticketForSeats: 'Ticket for {count} seats',
      podPage: 'Pod page',
      photos: 'Photos',
      supportShort: 'Support',
      ticketShort: 'Ticket',
      cantMakeIt: 'Can’t make it?',
      cantMakeItBody: 'You can back out and we look for someone to take your spot.',
      howWasIt: 'How was it?',
      howWasItBody: 'Your rating helps the host and the venue.',
      rateStar: 'Rate {count} out of 5',
      paymentHeading: 'Payment',
      discountLabel: 'Discount',
      coinsUsedLabel: 'Coins used',
      freeLabel: 'Free',
      title: 'Pod History',
      // mWeb only — its page carries an overline above the heading.
      overline: 'Pods',
      joinedPods: 'Joined Pods',
      subtitle: 'Tap any pod you joined to view details, actions, refund status, and timeline.',
      searchPlaceholder: 'Search joined pods…',
      searchAria: 'Search joined pods',
      empty: 'Pods you have joined will appear here.',
      noPodsFound: 'No Pods Found',
      noPodsFoundBody:
        "We couldn't find any enrolled Pods matching your search or filters. Try a different search or change your filters to explore more of your Pod history.",
      pod: 'Pod',
      joinedOn: 'Joined {date}',
      notFound: 'Pod history record not found.',
      // mWeb only — the native list is inside a stack screen with its own back.
      backToPodHistory: 'Back to pod history',
      // Filter + sort. mWeb opens popovers, native bottom sheets, so a few of
      // these are rendered by one surface only.
      filter: 'Filter',
      filterCount: 'Filter ({count})',
      sort: 'Sort',
      filterByCategory: 'Filter by category',
      superCategory: 'Super Category',
      category: 'Category',
      // mWeb only — its selects need an explicit "no choice" row.
      none: 'None',
      all: 'All',
      selectSuperFirst: 'Please select a Super Category first.',
      reset: 'Reset',
      // Native only — its sheet controls are pressable stacks.
      resetFilters: 'Reset filters',
      applyFilters: 'Apply filters',
      closeFilters: 'Close filters',
      done: 'Done',
      close: 'Close',
      sortDateNewest: 'Date · Newest first',
      sortDateOldest: 'Date · Oldest first',
      sortPriceLowHigh: 'Price · Low to High',
      sortPriceHighLow: 'Price · High to Low',
      // The booking's own state. "Visited" replaces "Joined" once they were
      // checked in at a pod that has happened — never on the clock alone.
      statusJoined: 'Joined',
      statusVisited: 'Visited',
      statusBackoutInProcess: 'Backout in process',
      statusBackedOut: 'Backed out',
      // A free pod's exit is not a backout.
      statusSpotCancelled: 'Spot cancelled',
      // The refund words come from the request rather than the booking.
      refundNotStarted: 'Not started',
      refundPending: 'Criteria pending',
      refundProcessed: 'Refund initiated',
      refundNotEligible: 'Not initiated',
      refundChip: 'Refund: {status}',
      refundStatusToast: 'Refund status: {status}',
      refundPendingNote:
        'Refund is waiting for criteria completion. Support can help if the status looks wrong.',
      // The summary card.
      podDetailsTitle: 'Pod details',
      dateNotAvailable: 'Date not available',
      freePod: 'Free pod',
      paidPod: 'Paid pod {amount}',
      // mWeb only — native shows the seat count inside the backout sheet.
      seatsChip: '{count} seats',
      actions: 'Actions',
      timeline: 'Timeline',
      // mWeb only — the native actions row simply drops to Invoice + Support.
      podRemovedNotice:
        'This pod was removed. Your booking record stays here — download your invoice or contact support.',
      goToPodDetails: 'Go to Pod Details',
      backoutPod: 'Backout Pod',
      backingOut: 'Backing out…',
      cancelSpot: 'Cancel Spot',
      cancellingSpot: 'Cancelling…',
      rejoinPod: 'Rejoin Pod',
      rejoining: 'Rejoining…',
      invoice: 'Invoice',
      downloading: 'Downloading…',
      contactSupport: 'Contact Support',
      // Native only — mWeb's ticket button says what the file contains.
      ticket: 'Ticket',
      // mWeb only — its ticket query fails before the PDF is even requested.
      ticketNotAvailableForBooking: 'Ticket not available for this booking',
      backoutTerms: 'Backout Terms & Conditions',
      generalTerms: 'General Terms',
      backoutRecorded: 'Backout request recorded',
      rejoinedSuccess: 'Rejoined pod successfully',
      // The rejoin dialog.
      rejoinTitle: 'Rejoin this pod?',
      rejoinBody:
        "You'll rejoin this pod for free — no payment is required. Your spot is restored and stays active until the pod completes.",
      rejoinFree: 'Rejoin for free',
      cancel: 'Cancel',
      // Native only — its confirm control is a pressable stack.
      confirmRejoin: 'Confirm rejoin',
      // The replacement notice beside a released seat.
      findingReplacement: 'We are finding your replacement',
      refundDetails: 'Refund details',
      replacementRefundNote:
        'We are finding your replacement. If someone fills your spot, the refund will be initiated with {pct}% deduction.',
      // Products bought with the booking, and where they are.
      productsAndTracking: 'Products & tracking',
      // mWeb only — the native card is handed its orders already loaded.
      loadingProducts: 'Loading your products…',
      trackingRefreshError: "Couldn't refresh tracking just now.",
      trackShipment: 'Track shipment',
      pickupCode: 'Pickup code:',
      awb: 'AWB {awb}',
      fulfilShip: 'Ship to me',
      fulfilPickup: 'Pick up at venue',
      statusOrderPlaced: 'Order placed',
      statusPreparingShipment: 'Preparing shipment',
      statusCourierAssigned: 'Courier assigned',
      statusPickupScheduled: 'Pickup scheduled',
      statusShipped: 'Shipped',
      statusOutForDelivery: 'Out for delivery',
      statusDelivered: 'Delivered',
      statusReadyForPickup: 'Ready for pickup',
      statusPickedUp: 'Picked up',
      statusCancelled: 'Cancelled',
      statusReturnedToOrigin: 'Returned to origin',
      statusFulfilmentFailed: 'Fulfilment failed',
    },
    // The marketing image shown over the app on open. Only the chrome is
    // localized — the picture and the CTA label are campaign data, written by
    // whoever set the popup up in the Marketing portal.
    appPopup: {
      close: 'Close',
      tapToClose: 'Tap anywhere to close',
      appPopup: 'App popup',
    },
    // "Pod Club Admin" in the host's per-pod action menu: who runs the club this
    // pod belongs to, and how to reach them. The contact rows themselves are
    // rendered by the shared ClubAdminCard, so only the chrome is keyed here.
    // `menuItem` is duplicated word-for-word at `shell.podClubAdmin.menuItem`
    // because @duncit/host-pod-actions resolves the label from whichever
    // namespace the calling surface ships.
    podClubAdmin: {
      menuItem: 'Pod Club Admin',
      title: 'Pod Club Admin',
      caption: 'Contact the Club Admin',
      // A club with no admin assigned yet is normal, not an error — the pod
      // still runs, there is just nobody to call.
      none: 'This pod’s club has no admin assigned yet.',
      loadFailed: 'The club admin could not be loaded. Please try again.',
      // Raising a ticket carries the pod through, so support never has to ask
      // which pod this is about.
      support: 'Raise a support ticket',
      close: 'Close',
      // Messages every admin of the pod's club by email and WhatsApp with the
      // pod attached. The venue's pod sheet reads the same four outcomes.
      askHelp: 'Ask for help',
      askHelpSending: 'Asking…',
      askHelpSent: 'The club admin has your request, with this pod’s details. They will reach out soon.',
      askHelpAlready: 'You already asked about this pod today — the club admin has your request.',
      askHelpNoAdmin: 'This pod’s club has no admin to ask yet. Raise a support ticket instead.',
      askHelpFailed: 'The request could not be sent. Please try again.',
    },
    // Rating a pod after it happens. Each part is asked separately because a
    // guest can love the evening and still have been let down by the room —
    // the aspect labels are keyed from @duncit/utils' POD_FEEDBACK_ASPECT_KEY,
    // so the two apps ask word-for-word the same questions.
    podFeedback: {
      title: 'How was “{title}”?',
      subtitle: 'Rate whichever parts you have an opinion on. Only the first is needed.',
      aspectOverall: 'Overall pod experience',
      aspectHost: 'Host',
      aspectVenue: 'Venue',
      aspectClubAdmin: 'Club admin',
      aspectSafety: 'Safety',
      aspectFood: 'Food',
      aspectOther: 'Anything else',
      comments: 'Comments',
      commentsPlaceholder: 'Tell us more (optional)',
      skip: 'Not now',
      close: 'Close',
      // Closing the prompt without answering asks one more question, so the
      // pop-up knows whether it is allowed to come back. Without it, "again
      // and again" is the only behaviour a dismiss can have.
      remindTitle: 'Should we ask you again?',
      remindBody:
        'Your rating is how the host, the venue and the club find out how “{title}” actually went.',
      remindLater: 'Remind me next time',
      remindNever: 'Do not remind me again',
      submit: 'Submit',
      submitting: 'Sending…',
      rateAspect: 'Rate {aspect} {stars} out of 5',
      failed: 'That could not be sent. Please try again.',
      // The standalone page behind the link a host shares with their guests.
      pageTitle: 'Rate this pod',
      loadFailed: 'That pod could not be opened. Check the link and try again.',
      // The link gets forwarded. Whoever opens it without having been marked
      // present is told which of the two things is missing, so they know
      // whether to book or to ask the host.
      noAccess:
        'You do not have access to this link because you have not joined this pod, or your attendance has not been marked by the host.',
      saved: 'Thanks — your rating has been saved.',
      alreadyRated: 'You already rated this pod. Change anything you like and send it again.',
      update: 'Update rating',
      updating: 'Saving…',
      done: 'Done',
      // The feedback link in the host's pod menu: the row opens the form, and
      // the two icons beside it hand the link to someone else.
      feedbackLink: 'Feedback link',
      shareLink: 'Share feedback link',
      copyLink: 'Copy feedback link',
      shareMessage: 'How was “{title}”? Tell us in a minute:',
      linkCopied: 'Feedback link copied',
      copyFailed: 'Could not copy the link. Copy it from the feedback page instead.',
    },
    /**
     * A pod’s own photos and videos — the Upload Pod Media page.
     *
     * The host opens it from Your Pods > ⋮, and the people who came open the
     * same page from the link the host sends them — so the copy speaks to both
     * and the page decides which half to show.
     */
    podMedia: {
      uploadPodMedia: 'Upload Pod Media',
      back: 'Back',
      hostIntro:
        'Add the photos and videos from this pod. Whatever you and your guests add here is what the Complete Pod screen shows.',
      guestIntro: 'Add your photos and videos from this pod so the host and everyone who came can see them.',
      addMedia: 'Add photos or videos',
      uploading: 'Saving to this pod…',
      empty: 'Nothing has been added to this pod yet.',
      itemsHeading: '{count} on this pod',
      byHost: 'Host',
      byGuest: 'Guest',
      uploadedBy: 'Added by {name}',
      remove: 'Remove',
      removed: 'Removed',
      added: '{count} added',
      // The link gets forwarded, so whoever opens it without having been marked
      // present is told why rather than shown a picker that would be refused.
      notInvited:
        'Only the host and the people whose attendance was marked can add media to this pod. Ask the host to mark you present.',
      cancelled: 'This pod was cancelled, so nothing more can be added to it.',
      shareLink: 'Share upload link',
      copyLink: 'Copy upload link',
      linkCopied: 'Upload link copied',
      shareHeading: 'Ask your guests for their photos',
      shareBody:
        'Send this link to the people who came. It opens this same page for anyone you marked present.',
      shareMessage: 'Add your photos from “{title}” here:',
      retry: 'Try again',
      loadFailed: 'That pod could not be opened. Check the link and try again.',
    },
    // What to say when a payment does not complete. Three outcomes, three
    // answers — a buyer whose money may have left their account must not be
    // told their payment was "cancelled".
    payment: {
      cancelledTitle: 'Payment cancelled',
      cancelledBody: 'You closed the payment before it went through. Nothing has been charged.',
      failedTitle: 'Payment did not go through',
      failedBody: 'Your bank did not approve this payment, so nothing has been charged.',
      timeoutTitle: 'We did not hear back in time',
      timeoutBody:
        'The payment gateway stopped responding, so we cannot confirm whether this went through.',
      // The reassurance, and the reference to hold us to it.
      moneySafe:
        'Your money is safe. If it was deducted, we will refund it to the way you paid.',
      ticketRaised: 'Your support ticket is {ticket}',
      ticketPending: 'Opening a support ticket…',
      ticketFailed:
        'We could not open a support ticket automatically — please contact support with this payment.',
      gatewaySaid: 'The gateway said: {reason}',
      retry: 'Retry payment',
      close: 'Close',
      // Razorpay's payment id — what a buyer reads out to their bank or support.
      transactionIdLabel: 'Transaction ID: {id}',
      copyTransactionId: 'Copy transaction ID',
      transactionIdCopied: 'Transaction ID copied',
      deductedNotice:
        'If your payment has been deducted, we will refund it to the way you paid. You can retry the payment or use the support option below.',
      // The same, once the refund time set in Finance has loaded.
      deductedNoticeDays: {
        one: 'If your payment has been deducted, we will refund it to the way you paid within {count} day. You can retry the payment or use the support option below.',
        other: 'If your payment has been deducted, we will refund it to the way you paid within {count} days. You can retry the payment or use the support option below.',
      },
      supportHeading: 'Support',
      deductedButton: 'My payment was deducted but booking was not completed.',
      // "My payment was deducted" — the evidence a buyer gives before a
      // PAYMENT support ticket is opened (pod checkout only, mWeb + native).
      claim: {
        title: 'Payment deducted?',
        intro: 'Show us the deduction and our support team will check it with your bank.',
        optionsLabel: 'How would you like to show the deduction?',
        optionScreenshot: 'Upload Payment Screenshot',
        optionStatement: 'Upload Bank Statement showing the deduction',
        optionTransactionId: 'Enter Transaction ID',
        screenshotHint: 'Add up to {max} screenshots of the payment from your bank or UPI app.',
        statementHint: 'Add up to {max} images or PDFs of your bank statement showing the deduction.',
        filesCount: 'Files ({count}/{max})',
        addFiles: 'Add files',
        wrongFileType: 'This file type cannot be added here.',
        uploadFailed: 'That file could not be uploaded. Please try again.',
        filesRequired: 'Add at least one file.',
        tooManyFiles: 'You can add up to {max} files.',
        transactionIdLabel: 'Transaction ID',
        transactionIdHint: 'The UTR, reference number or Razorpay payment ID (pay_…) from your bank or UPI app.',
        transactionIdRequired: 'Enter the transaction ID.',
        transactionIdInvalid: 'Enter 6–40 letters or digits. Only - and _ are allowed.',
        contactNotice: 'Our support team will contact you on these',
        phoneLabel: 'Phone',
        emailLabel: 'Email',
        missingContact: 'Not added',
        submit: 'Open Support Ticket',
        submitting: 'Opening ticket…',
        success: 'Ticket {ticket} opened. Our support team will get back to you.',
        alreadyOpen: 'You already have an open ticket for this payment: {ticket}.',
        error: 'We could not open a support ticket. Please try again.',
        cancel: 'Cancel',
        done: 'Done',
      },
    },
    // The seven postal-address parts. One namespace, because the SAME block is
    // rendered by checkout billing and by the account address book on both
    // surfaces — a second copy per form is exactly the drift rule 40 forbids.
    address: {
      line1: 'Address line 1',
      line2: 'Address line 2 (optional)',
      landmark: 'Landmark (optional)',
      city: 'City',
      state: 'State',
      pincode: 'Pincode',
      country: 'Country',
      addressLine1: 'Address line 1',
      addressLine2: 'Address line 2',
      labelHomeOffice: 'Label (Home, Office…)',
      phone: 'Phone',
      receiverName: 'Receiver name',
      useAsMyDefaultAddress: 'Use as my default address',
      // What a saved address refuses, on mWeb and native alike (rule 27). The
      // shapes behind them are @duncit/regex's, so the two apps cannot drift on
      // what a name, a number or a postal code is.
      validation: {
        labelRequired: 'Give this address a label',
        nameRequired: 'Enter the name to deliver to',
        nameInvalid: 'Name can use letters, spaces, apostrophes and periods only',
        phoneInvalid: 'Enter a valid phone number',
        line1Required: 'Address line 1 is required',
        cityRequired: 'City is required',
        stateRequired: 'State is required',
        pincodeInvalid: 'Enter a valid pincode',
      },
    },
    // The cart: the products waiting to be paid for, and the header button that
    // leads back to them.
    cart: {
      title: 'Cart',
      empty: 'Your cart is empty',
      emptyBody: 'Add products from any Pod Shop and they will wait for you here.',
      // The empty-cart CTA. Both surfaces send the buyer to the Pod Shop, so
      // they share the one label (rule 27).
      exploreShop: 'Explore Pod Shop',
      total: 'Cart total',
      checkout: 'Proceed to checkout',
      clear: 'Clear cart',
      productsTotal: 'Products total',
      // The money is formatted by @duncit/utils and passed in; only the word
      // around it is copy.
      unitEach: '{price} each',
      freeDelivery: 'Free delivery',
      removeItem: 'Remove {name}',
      // The Cart | Wishlist tabs on the cart screen (mWeb + native).
      tabsLabel: 'Cart and wishlist',
      tabCart: 'Cart',
      tabWishlist: 'Wishlist',
      moveToWishlist: 'Move to wishlist',
      // Each row's accessible name starts with the visible label (WCAG 2.5.3).
      moveToWishlistItem: 'Move to wishlist: {name}',
      moveToCart: 'Move to cart',
      moveToCartItem: 'Move to cart: {name}',
      removeFromWishlist: 'Remove {name} from wishlist',
      wishlistEmpty: 'Your wishlist is empty',
      // The "your cart is calling" nudge above the bottom bar. Explicit
      // One/Many pairs, like checkout's seats, for the key gate.
      nudgeTitle: 'Your cart is calling',
      nudgeBodyOne: '1 item is waiting for you. Check out before it sells out.',
      nudgeBodyMany: '{count} items are waiting for you. Check out before they sell out.',
      nudgeCheckout: 'Checkout now',
      nudgeLater: 'Remind me next time',
      nudgeMute: "Don't remind me again",
      nudgeDismiss: 'Dismiss cart reminder',
      // The Cart tab's accessible name while it carries a count — it starts
      // with the visible "Cart" label. Explicit One/Many pair for the key gate.
      navCountOne: 'Cart, 1 item',
      navCountMany: 'Cart, {count} items',
    },
    // The one cart control every product card carries — pod shop, product
    // page, cart line and venue menu (mWeb + native): a round "+" that becomes
    // a "remove / count / add" pill, and the short notice it leaves on the card.
    cartControl: {
      add: 'Add {name}',
      increase: 'Add one more {name}',
      decrease: 'Remove one {name}',
      remove: 'Remove {name}',
      quantity: '{name} quantity',
      added: 'Item added',
      removed: 'Item removed',
      // The floating button over the venue menu, and its accessible name.
      // Explicit One/Many pairs for the key gate.
      foodCartOne: '1 item',
      foodCartMany: '{count} items',
      foodCartOpenOne: 'View cart, 1 item, {total}',
      foodCartOpenMany: 'View cart, {count} items, {total}',
    },
    // The money path: the pod-membership checkout, the standalone product
    // checkout, and the confirmation both of them end on. mWeb and the native
    // app render the SAME journey (rule 27), so a key here is used by BOTH
    // unless its comment says which surface renders it.
    //
    // Plurals ship as explicit One/Many pairs: the key-verification gate needs
    // every leaf rendered via a literal t('…'), which the translator's
    // `.one/.other` siblings would fail.
    checkout: {
      seatsOne: '1 seat',
      seatsMany: '{count} seats',
      // Page chrome.
      title: 'Checkout',
      heading: 'Confirm your spot',
      productTitle: 'Product checkout',
      // mWeb only — native's screen title is the whole header.
      productHeading: 'Complete your order',
      // Native only — mWeb renders a skeleton instead of an unavailable state.
      unavailable: 'Checkout is unavailable right now. Please try again later.',
      nothingToCheckout: 'Nothing to checkout',
      noProductsInCart: 'There are no products in your cart.',
      backToCart: 'Back to cart',
      // mWeb only — the pod checkout can be opened with no pod at all.
      backToHome: 'Back to Home',
      // The pod order summary.
      ticket: 'Ticket',
      podBooking: 'Pod booking',
      ticketMultiplier: 'Ticket {price} x {seats} seats',
      // mWeb prices the pod line as the whole payable, native as the pre-GST
      // subtotal, so each labels the number it actually shows.
      ticketPrice: 'Ticket price',
      subtotal: 'Subtotal',
      // Product checkout only — it lists the tax as a component of the price above it.
      inclusiveOf: 'Inclusive of:',
      // The pod bill reads like a GST invoice: discounts come off the value
      // BEFORE tax, so subtotal and discounts are excl. GST and the GST row is
      // charged on the taxable value left after them.
      subtotalExclGst: 'Subtotal (excl. GST)',
      taxableValue: 'Taxable value',
      gst: 'GST ({pct}%)',
      // Money taken OFF the bill, listed in the breakdown itself rather than
      // only under the pay button — a total that ignores a discount the buyer
      // can see applied above it reads as the discount having failed. The coin
      // row reuses `mweb.coin.checkoutTitle`, so only the coupon needs a label.
      couponDiscount: 'Coupon {code}',
      // Every charge is rounded UP to the whole rupee. The difference is its own
      // row, after the tax lines — it is not taxed — and only when above zero.
      roundOff: 'Round off',
      totalPayable: 'Total payable',
      // The ticket price taken apart: every row is already inside it.
      includedTitle: 'Your ticket price of {amount} includes',
      includedPodPrice: 'Pod price',
      includedPlatformFee: 'Platform fee ({pct}%)',
      includedNote: 'These are already in your total. Nothing extra is added.',
      // What an account must have before it can pay. The server refuses the
      // payment without these, so the buyer is told BEFORE entering a card
      // rather than being turned away at the end. Keys are looked up by
      // requirement from CHECKOUT_REQUIREMENT_KEYS, so the names must match.
      needTitle: 'Finish setting up your account',
      needIntro: 'We need these before you can pay:',
      needPhone: 'A phone number on your profile',
      needEmailVerified: 'A verified email address',
      needContactVerified: 'A verified email address or WhatsApp number',
      // Where a pod ticket goes, and the offer to add WhatsApp before paying.
      // Every verified contact gets the ticket; each is listed under this with its icon.
      ticketOnEmail: 'Your ticket will come on email',
      ticketOnWhatsapp: 'Your ticket will come on WhatsApp',
      ticketOnBoth: 'Your ticket will come on email and WhatsApp',
      wantWhatsapp: 'Want it on WhatsApp too? Verify your WhatsApp number.',
      whatsappAskTitle: 'Get tickets on WhatsApp too?',
      yesVerifyWhatsapp: 'Yes, verify WhatsApp',
      noEmailOnly: 'No, email only',
      emailOnlyNote: 'Ticket will go by email only. You can add WhatsApp later from your profile.',
      openingPayment: 'Opening secure payment…',
      oneStepTitle: 'One step before you pay',
      oneStepBody: 'Where should your ticket go? Verify any one.',
      oneStepShopBody: 'Verify any one so we can reach you about your order.',
      receiptEmailHint: 'Your receipt is sent here.',
      deliveryPhoneHint: 'The courier calls this number.',
      verifyOnWhatsapp: 'Verify on WhatsApp',
      verifyMyEmail: 'Verify my email',
      needAction: 'Go to profile',
      // Venue charges are settled at the door and are NOT part of the online
      // payment, which is the one thing this copy has to make unmistakable.
      venueCharges: 'Venue Charges',
      venueChargesAbout: 'About venue charges',
      venuePayAtVenue: 'Payable directly at the venue',
      venueChargesIntro: 'Charges paid directly to the venue, not to Duncit.',
      venueChargesTotal: 'Total venue charges',
      venueChargesNote: 'Pay this directly at the venue — it is not included in your online payment.',
      venueChargesPaid: 'Venue charges {amount} are payable directly at the venue.',
      close: 'Close',
      // Coupons.
      couponCode: 'Coupon code',
      couponApply: 'Apply',
      // mWeb only — the native button swaps its label for a spinner.
      couponApplying: 'Applying…',
      // Native only — its controls are pressable stacks and carry their own
      // accessible names; mWeb's are real buttons labelled by their text.
      couponApplyAria: 'Apply coupon',
      couponRemoveAria: 'Remove coupon',
      couponRemove: 'Remove',
      // mWeb only — native states the applied coupon as code · −amount.
      couponApplied: '{code} applied',
      couponsAvailableOne: 'View 1 available coupon',
      couponsAvailableMany: 'View {count} available coupons',
      couponsTitle: 'Available coupons',
      couponsEmpty: 'No coupons available right now.',
      // Native only — the sheet has its own close control.
      couponsClose: 'Close coupons',
      couponPickAria: 'Apply {code}',
      couponPercentOff: '{pct}% off',
      couponForPod: 'For this pod',
      couponAllPods: 'All pods',
      couponMin: 'Min {amount}',
      // The pay step.
      paymentDetails: 'Payment details',
      pay: 'Pay {amount}',
      // Native only — its button needs a label before the total is known.
      payNow: 'Pay now',
      processing: 'Processing…',
      // What the discount did, said once per surface: mWeb strikes the old
      // total and names the saving, native names what is actually charged.
      youSave: 'you save {amount}',
      youPay: 'You pay {amount}',
      // mWeb only.
      receiptNote: 'Receipt and invoice will be sent after successful payment.',
      // Native only — the footer under its pay button.
      dummyGatewayNote: 'Dummy gateway — no real money is charged.',
      razorpayNote: 'Payments secured by Razorpay.',
      // The read-only contact block. It is edited from the profile, never here.
      contactDetails: 'Contact details',
      contactName: 'Name',
      contactEmail: 'Email',
      contactPhone: 'Phone',
      // Typed on a shipped order: the courier calls this number.
      deliveryPhone: 'Phone number for delivery',
      contactEditNote: 'To change these, edit your profile.',
      // Native only — mWeb shows skeleton lines while the profile loads.
      contactLoading: 'Loading your details…',
      // Billing address + GST.
      billingAddress: 'Billing address',
      sameAsMain: 'Same as my main address',
      saveAsMain: 'Save this as my main address',
      billingEmail: 'Billing email (optional)',
      // Native only — mWeb's field carries no helper line.
      billingEmailHint: 'Leave blank to use your contact email.',
      pincodeHint: '4–10 digits',
      gstDetails: 'GST details',
      hasGstin: 'I have a GSTIN (for business invoice)',
      // Native only — its switch needs a name of its own.
      hasGstinAria: 'I have a GSTIN',
      gstin: 'GSTIN',
      gstinHint: '15-character GSTIN',
      // The saved-address picker. mWeb is one labelled select; native is a
      // field that opens a sheet, so it has more parts to name.
      deliverToSaved: 'Deliver to a saved address',
      deliverTo: 'Deliver to',
      selectAddress: 'Select address',
      chooseAddress: 'Choose a saved address',
      addressDefault: '(default)',
      // The blocking overlay while a payment is in flight. The instruction
      // names the thing the buyer must not close, which differs by medium.
      processingTitle: 'Processing your payment…',
      processingNoteWeb: 'Please don’t close this tab.',
      processingNoteApp: 'Please don’t close this screen.',
      // Shown when the verification request itself dies (timeout, dropped
      // connection, a 502 mid-deploy) and the client falls back to asking the
      // server what happened. The money has already moved, so this is progress,
      // not a failure, and it never names the network. Both lines render INSIDE
      // the same blocking overlay, above the "don't close this" note — a buyer
      // who is shown a spinner and nothing else for thirty seconds pays again.
      confirmingTitle: 'Confirming your payment…',
      confirmingPayment:
        'Your payment went through — we’re confirming it with the bank. Please don’t pay again; this can take a minute.',
      // The product order summary.
      orderSummary: 'Order summary',
      yourOrder: 'Your order',
      lineQty: 'Qty {qty}',
      delivery: 'Delivery',
      deliveryEnterPincode: 'Enter pincode',
      deliveryCalculating: 'Calculating…',
      deliveryTotal: 'Delivery total',
      deliveryFree: 'Free',
      deliveryEstimated: '{courier} (estimated)',
      deliveryEstimatedNote: 'Estimated delivery — final charge confirmed at checkout.',
      // Under the Pay button while it is shut because the delivery charge for
      // the cart and pincode on screen is not known yet. The key names come
      // from DELIVERY_QUOTE_BLOCK_KEYS in @duncit/utils, so they must match.
      deliveryBlockPincode: 'Add a delivery address with a valid pincode to see the delivery charge.',
      deliveryBlockCalculating: 'Calculating the delivery charge…',
      deliveryBlockFailed: 'We could not calculate the delivery charge. Please try again before you pay.',
      deliveryRetry: 'Try again',
      viewProduct: 'View {name} details',
      // The confirmation.
      successTitle: 'Payment successful',
      // mWeb only — its confirmation is a full page with room to say more.
      successOverline: 'You are in',
      successSubtitle: 'Your slot is booked. A receipt with the invoice has been emailed to you.',
      // A FREE pod's instant join lands on the same confirmation, with nothing paid.
      freeJoinTitle: 'Spot confirmed',
      freeJoinSubtitle:
        'This pod is free, so there is nothing to pay. Your ticket is ready — download it below or find it any time in Pod History.',
      paymentId: 'Payment ID',
      amountPaid: 'Amount paid',
      paidOn: 'Paid on',
      invoiceLabel: 'Invoice',
      downloadInvoice: 'Download invoice',
      // Native only — its download buttons say so while they work.
      preparing: 'Preparing…',
      yourBooking: 'Your booking',
      home: 'Home',
      goHome: 'Go home',
      viewBookings: 'View bookings',
      myBookings: 'My bookings',
      alreadyBookedTitle: 'Pod already booked',
      alreadyBookedMessage:
        'You have already booked this pod. You can find your booking in Pod History.',
      alreadyBookedStay: 'Stay here',
      alreadyBookedHistory: 'Go to Pod History',
      // mWeb only — its confirmation returns to the profile, not the bookings
      // list, so the label names where it actually goes.
      myProfile: 'My Profile',
      myOrders: 'My orders',
      // Both apps — each button shows only once its wallet is set up in the
      // Tech portal, so neither ever has to apologise.
      appleWallet: 'Add to Apple Wallet',
      googleWallet: 'Add to Google Wallet',
      // Deprecated, these three: read by app versions from before real wallet
      // passes (Apple said "not yet", Google opened a calendar event).
      appleWalletUnavailable:
        'Apple Wallet pass is not available yet. Invoice download is separate below.',
      calendarEventFallback: 'Duncit Pod',
      calendarDetails: 'Your Duncit booking is confirmed.',
      // Opening a wallet link failed (no browser, or the OS refused the URL).
      walletOpenFailed: 'Could not open your wallet. Please try again.',
      // What went wrong. A buyer reads these instead of the payable, so they
      // say what happened to the money and what to do next.
      errorFailed: 'Payment failed. Please try again.',
      errorNotConfigured: 'Online payments are not configured yet. Please try again later.',
      errorNotVerified: 'Payment could not be verified.',
      // The end of the confirmation wait: we still cannot say the payment
      // settled, but the buyer HAS paid. So it says what is true, tells them
      // where their booking will appear, and stops them paying twice — never
      // "timeout", never a raw network message.
      errorConfirmPending:
        'Your payment is being confirmed — please don’t pay again. It will appear in your bookings shortly, and we’ll email your receipt once it’s confirmed.',
      // The other two endings. The poll returns whichever status the server
      // settled on, so a payment that definitively FAILED or was REFUNDED must
      // be told so — sending that buyer to wait for a booking that will never
      // exist is worse than the timeout we are hiding.
      errorConfirmFailed:
        'Your payment did not go through, so nothing has been booked. Any amount debited will be returned by your bank automatically — please try again.',
      errorConfirmRefunded:
        'This payment was refunded, so nothing has been booked. The amount is on its way back to your account — please try again if you still want to book.',
      errorCouponInvalid: 'Invalid coupon code',
      errorInvoiceUnavailable: 'Invoice not available',
      // mWeb only — it creates the gateway order itself and can fail before
      // the sheet ever opens, and it downloads the ticket from this page.
      errorStart: 'Could not start the payment. Please try again.',
      errorTicketUnavailable: 'Ticket not available',
      errorTicketNotReady: 'Ticket not ready yet — check your email shortly.',
      // Native only.
      errorCouponApply: 'Could not apply coupon',
      errorInvoiceDownload: 'Could not download invoice.',
      errorTicketDownload: 'Could not download ticket.',
      // Zod messages. They are copy like any other — the person who reads them
      // is the person filling the form in. Email uses `auth.validation.*`,
      // which already says the same two things.
      validation: {
        nameMax: 'Name must be 160 characters or fewer',
        nameInvalid: 'Name can use letters, spaces, apostrophes and periods only',
        phoneCodeInvalid: 'Use a code like +91',
        phoneInvalid: 'Phone must contain only digits (6-15 digits)',
        line1Required: 'Address line 1 is required',
        line1Max: 'Address line 1 must be 200 characters or fewer',
        line2Max: 'Address line 2 must be 200 characters or fewer',
        landmarkMax: 'Landmark must be 160 characters or fewer',
        cityRequired: 'City is required',
        cityMax: 'City must be 120 characters or fewer',
        stateRequired: 'State is required',
        stateMax: 'State must be 120 characters or fewer',
        pincodeInvalid: 'Enter a valid pincode',
        pincodeMax: 'Pincode must be 10 characters or fewer',
        countryMax: 'Country must be 80 characters or fewer',
        billingEmailInvalid: 'Enter a valid billing email',
        // The two surfaces cap GSTIN and the billing email at different
        // lengths, so these say "too long" rather than a number that would be
        // wrong on one of them.
        billingEmailMax: 'Billing email is too long',
        gstinInvalid: 'Enter a valid 15-character GSTIN',
        gstinMax: 'GSTIN is too long',
      },
      dummy: 'Dummy',
      failedPayment: 'Failed Payment',
      razorpay: 'Razorpay',
      simulate: 'Simulate',
      simulateFailureToggle: 'Simulate a payment failure (testing)',
      successfulPayment: 'Successful Payment',
      dummyGatewayOnly: 'Dummy gateway only',
    },
    // Smart Incentive, on mWeb and native alike. The member's offer on a pod
    // page and its checkout lines, then the host's editor in Create Pod and
    // Edit Pod — the editor keys are rendered through `mwebSmartIncentiveLabels`
    // in @duncit/utils and are word-for-word identical to `shell.smartIncentive`.
    smartIncentive: {
      offerTitle: 'Get {pct}% off this pod',
      offerBody: 'Book now and your tickets cost {pct}% less. The discount is applied automatically at checkout.',
      offerPrice: '{price} per ticket instead of {fullPrice}',
      offerBook: 'Book now',
      offerLater: 'Maybe later',
      unlockedNote: '{pct}% offer applied',
      checkoutLine: 'Smart Incentive ({pct}% off)',
      checkoutSaved: 'Smart Incentive',
      title: 'Smart Incentive',
      switchLabel: 'Offer a discount to members who are still deciding',
      hint: 'Members who stay on your pod page without booking get a one-time offer. The discount comes out of your earnings.',
      pctLabel: 'Discount %',
      maxHint: 'Up to {max}% off',
      pricePreview: 'With the offer, a ticket costs {price}',
      learnMore: 'How it works',
      errorRequired: 'Enter the discount',
      errorPctMin: 'Discount must be a whole number of at least 1%',
      errorPctMax: 'Discount can’t be more than {max}%',
      infoTitle: 'What is Smart Incentive?',
      infoWhat:
        'When a member stays on your pod page for {seconds} seconds without booking, they see a one-time offer: book now and get your discount.',
      infoWho: 'Only members who see the offer get the discount. Everyone else pays your full ticket price.',
      infoCut:
        'The discount comes out of your share: your payout is worked out on what members actually pay, so each discounted booking earns you less.',
      infoChange:
        'You can change the discount or switch it off anytime by editing the pod. Switching it off withdraws offers members have not used yet.',
      gotIt: 'Got it',
    },
    // Loyalty's commission offers: the banner on Create a Pod, the Host and Venue
    // Studio, and the note on the earnings panel. Both surfaces, through
    // describeCommissionOffer / appliedCommissionOfferNote in @duncit/utils.
    commissionOffer: {
      chargePlatformFee: 'platform fee',
      chargeHostCommission: 'host commission',
      chargeVenueCommission: 'venue commission',
      chargeClubAdmin: 'club admin cut',
      listAnd: '{list} and {last}',
      nextPod: 'your next pod',
      nextPods: 'your next {count} pods',
      nextVenuePod: 'the next pod at {venue}',
      nextVenuePods: 'the next {count} pods at {venue}',
      free: 'No Duncit commission: no {charges} on {pods}. It is applied on its own.',
      off: '{pct}% off Duncit’s {charges} on {pods}. It is applied on its own.',
      left: '{left} of {limit} pods left',
      starts: 'Starts {date}',
      ends: 'Ends {date}',
      applied: 'Offer applied: {name}. Duncit’s charges below are already reduced.',
      appliedSaving: 'Offer applied: {name}. You earn {amount} more on this pod because Duncit takes less.',
    },
    // Creating a pod — the host's 4-step stepper (Basics → Location/Category/
    // Club → Venue & Slot → Pricing & Publish), its fields, its cover picker
    // and its pricing panel. mWeb and the native app render the SAME journey
    // (rule 27), so a key here is used by BOTH surfaces unless its comment says
    // which surface renders it.
    //
    // Plurals ship as explicit One/Many pairs: the key-verification gate needs
    // every leaf rendered via a literal t('…'), which the translator's
    // `.one/.other` siblings would fail.
    createPod: {
      // Page chrome.
      title: 'Create a Pod',
      // mWeb only — the native screen header is the title alone.
      autosaveNote: 'Your progress saves automatically — finish anytime from Host Management.',
      hostRequired: 'An approved host profile is required before creating pods.',
      becomeHost: 'Become a host',
      createFailed: 'Could not create the pod.',
      // The draft's save state in the header corner, and what is said when a
      // save fails as the host leaves or the draft cannot be opened.
      autosave: {
        saving: 'Saving…',
        saved: 'Saved',
        error: 'Not saved — retrying',
        leaveTitle: 'Leave without saving?',
        leaveMessage: 'Your latest changes could not be saved. If you leave now, they will be lost.',
        leave: 'Leave anyway',
        stay: 'Stay',
        loadFailed: 'Could not open this draft. Check your connection and try again.',
        retry: 'Try again',
      },
      // Stepper chrome. The step titles are also the label the Host Management
      // draft cards put on a half-finished pod.
      stepCounter: 'Step {step} of {total}',
      step1Title: 'Pod Basics',
      step2Title: 'Location, Category & Club',
      step3Title: 'Venue & Slot',
      step4Title: 'Pricing & Publish',
      step1Subtitle: 'Start with the core details so people understand what this pod is about.',
      step2Subtitle:
        'Where and what are you playing — location, category and the club it belongs to.',
      step3Subtitle: 'Pick a partner venue and lock in your date & time from its calendar.',
      step4Subtitle: 'Decide how much to charge, then review and publish your pod.',
      // The offer step a physical pod walks between Venue & Slot and Pricing.
      stepOfferTitle: 'Offer for Venue',
      stepOfferSubtitle: 'Say how you will pay the venue and what you need from it.',
      // The four-step stepper: What → Where & when → Money → Details. A virtual
      // pod's second step keeps step3TitleVirtual / step3SubtitleVirtual.
      flowWhatTitle: 'What',
      flowWhatSubtitle: "What you're hosting, and whether it's in person or online.",
      flowWhereTitle: 'Where & when',
      flowWhereSubtitle: "Pick a partner venue, then a time it's free.",
      flowMoneyTitle: 'Money',
      flowMoneySubtitle: 'What you offer the venue, and what members pay.',
      flowMoneySubtitleTicket: 'What members pay to join.',
      flowDetailsTitle: 'Details',
      flowDetailsSubtitle: 'Tell people what the pod is about.',
      nextTo: 'Next: {step}',
      // The step track: a finished step is a button back to itself.
      stepGoBack: 'Go back to {step}',
      // A blocked Next: the line above the footer's buttons, counting down as
      // each detail is fixed, and its button to the first one.
      stepBlocked: {
        one: '1 detail needs your attention',
        other: '{count} details need your attention',
      },
      stepBlockedShow: 'Show me',
      // Why Create Pod is greyed out on the last step.
      publishBlocked: "Your ticket price doesn't cover the costs yet.",
      // Pod mode cards: one line under each choice.
      modePhysicalHint: 'Meet at a partner venue',
      modeVirtualHint: 'Meet online with a link',
      // Title and description: characters used of the limit, always shown.
      charCount: '{count}/{max}',
      descriptionMinHint: 'At least {min} characters',
      categoryFor: 'Who the pod is for',
      ticketTitle: 'Ticket',
      moreOptions: 'More options',
      moreOptionsMoneyHint: 'Early-bird prices, Smart Incentive, payment terms, place charges, products',
      moreOptionsDetailsHint: 'Hashtags, more info, perks, reel',
      moreOptionsTimeHint: 'Pets coming along',
      earningsDetailHint: 'Collection, venue, fees and your share',
      // One short screen per job: its name on Next, its heading and one line.
      ownVenue: {
        duncit: 'Duncit venue',
        own: 'External venue',
        commission: '{pct}% commission',
        rules: {
          title: 'External venue: you deal with it yourself',
          talk: 'Talk to the venue and arrange everything with it yourself, cancellations too. Duncit has no involvement with this venue.',
          noContract: 'Duncit sends it no contract or request.',
          review: 'Duncit only checks the venue before your pod goes on sale.',
          money:
            'No venue charge. After GST, the club admin share and Duncit’s fees and {pct}% commission, the rest is yours.',
          noCharge: 'No venue charge is taken.',
        },
        saved: {
          title: 'Venues you used before',
          hint: 'Tap one to fill it in.',
          approved: 'Approved last time',
          pending: 'In review',
          rejected: 'Not approved last time',
          onGoogle: 'Linked to a Google Maps place',
          showAll: 'Show all ({count})',
          showLess: 'Show fewer',
          loadFailed: 'Your past venues could not be loaded. You can still add one below.',
          retry: 'Try again',
          details: 'Check or change the details',
          detailsHint: 'Name, address, landmark and photos',
        },
        search: 'Search on Google Maps',
        noResults: 'No places found. Type the details below.',
        searchUnavailable: 'Google search is not available right now. Type the details below.',
        linked: 'Linked to a Google Maps place',
        unlink: 'Remove this place',
        name: 'Venue name',
        address: 'Address',
        addressHint: 'The address members should go to.',
        landmark: 'Landmark (optional)',
        photos: 'Venue photos (optional)',
        reviewNote: 'Duncit checks the venue first. Your pod goes on sale once it is approved.',
        adminNote: 'This pod is at an external venue: {name}. Duncit has not onboarded it.',
        moveToDuncit: 'Move to a Duncit venue',
        validation: {
          name: 'Enter the venue name (2 to 120 characters).',
          address: 'Enter the address (5 to 300 characters).',
          landmark: 'Keep the landmark under 120 characters.',
          end: 'Pick when the pod ends.',
        },
      },
      screen: {
        category: { name: 'Type', title: 'What kind of pod?', hint: 'Choose how you meet and what it is about.' },
        place: { name: 'Club', title: 'Choose a club', hint: 'Pick the area, then the club.', hintVirtual: 'Pick the club.' },
        venue: {
          name: 'Venue',
          title: 'Choose a venue',
          hint: 'Pick the place and the space.',
          titleOwn: 'External venue',
          hintOwn: 'Tell us where it happens.',
          nameVirtual: 'Meeting',
          titleVirtual: 'Add the meeting',
          hintVirtual: 'Where will people join?',
        },
        time: { name: 'Time', title: 'When and how many?', hint: 'Set the people, date and time.' },
        offer: { name: 'Offer', title: 'Your offer to the venue', hint: 'Say how you will pay and what you need.' },
        ticket: { name: 'Ticket', title: 'Ticket price', hint: 'Free or paid.' },
        page: { name: 'Pod page', title: 'Name your pod', hint: 'Add a photo, a title and a short description.' },
        review: { name: 'Review', title: 'Check and create', hint: 'Tap Edit to change anything.' },
      },
      summaryGuests: '{count} guests',
      summaryFree: 'Free',
      summaryEdit: 'Edit',
      // The Start screen a new pod opens on: repeat a past pod, start from a
      // category, or start from scratch.
      start: {
        title: 'How do you want to start?',
        subtitle: 'Pick one. You can change anything later.',
        repeatTitle: 'Repeat a pod you hosted',
        repeatHint: 'Everything is copied from that pod. You pick a new date.',
        categoriesTitle: 'Or start from a category',
        showMore: 'Show more pods',
        showLess: 'Show fewer',
        scratch: 'Start from scratch',
        recentFailed: 'Your past pods could not be loaded. You can still start a new pod.',
        spots: { one: '1 spot', other: '{count} spots' },
      },
      back: 'Back',
      next: 'Next',
      createPod: 'Create Pod',
      creating: 'Creating…',
      cancel: 'Cancel',
      done: 'Done',
      remove: 'Remove',
      search: 'Search',
      loading: 'Loading…',
      // The AI content check: the chip on every step, and the guidelines dialog
      // it opens. The rules are listed one per key so a translator edits the
      // same rows an admin sees, rather than one blob.
      aiMonitoring: 'AI monitoring',
      aiMonitors: 'What AI monitors',
      // The blocking overlay between pressing Create Pod and an answer. The
      // wait IS the check reading the pod, so the screen says so rather than
      // showing a nameless spinner over a form the host must not edit now.
      aiMonitoringTitle: 'AI is monitoring…',
      aiMonitoringNote:
        'Reading your title, description, details, hashtags and photos against the community guidelines.',
      aiMonitoringHold: 'Please stay on this screen.',
      gotIt: 'Got it',
      guidelinesIntro:
        "When you tap Create Pod, our AI (GPT-4o) deep-checks everything you entered — title, description, details, hashtags and uploaded images — against Duncit's community guidelines.",
      guidelinesRule1: 'No phone numbers, emails or personal contact details.',
      guidelinesRule2: 'No external, social or payment links.',
      guidelinesRule3: 'No payment handles (UPI, Paytm, GPay, PhonePe, bank details).',
      guidelinesRule4: 'No abusive, hateful, sexual or offensive wording.',
      guidelinesRule5: 'No nude, explicit or unwanted images.',
      guidelinesRule6: 'Never ask people to contact or pay you off the platform.',
      guidelinesWarning:
        'If your content breaks these rules the pod will not be created, your Account Health can drop, and repeat violations can get your account temporarily or permanently blocked.',
      moderationTitle: 'Fix these before publishing',
      moderationDescription:
        'Our AI check found content that breaks the community guidelines, so the pod was not created. Fix the items below and try again.',
      // Native only — mWeb's dialog is the shared @duncit/ui one, which writes
      // this line itself.
      moderationFixIn: 'Fix in {step}',
      // Step 1 — Location, Category & Club.
      categoryLabel: 'Select Category',
      categoryHint: 'In which you want to host your session',
      categoryEmpty: 'Assigned after host onboarding',
      // The picker's middle row (Sports, Creative) and each sub-category chip's club count.
      categoryGroup: 'Category',
      categoryClubs: {
        one: '{count} club',
        other: '{count} clubs',
      },
      categoryNoClubs: 'No clubs here yet',
      // The Locality dropdown: the areas of the city the header has selected,
      // each with its club count. Picking one opens the club list under it.
      localityHeading: 'Locality',
      localityCityHint: 'Localities in {city}, your selected city',
      localityPlaceholder: 'Search your locality',
      editLocation: 'Edit location',
      // A new area or city clears the picks that belonged to the old one.
      locationResetNotice: 'Location changed. Pick the club, venue and slot again for the new area.',
      localitiesEmpty: 'No matching localities',
      // "Host again": Create Pod filled from one of the host's earlier pods.
      hostAgain: {
        copiedFrom: 'Copied from “{title}”. Pick a new date and slot; everything else is filled in.',
        // Shown when the pod's city is not the one picked in the header.
        otherCity: 'This pod is in {city}, like the original, not your selected city. Use Edit location on step 1 to move it.',
        clubUnavailable: 'The original club is no longer active. Pick another club on step 1.',
        venueUnavailable: 'The original venue is no longer taking pods. Pick another venue on step 3.',
        locationMissing: 'The original city is no longer available, so this pod starts in your selected city. Check the location on step 1.',
        categoryMissing: 'The original category is not one you can host now. Pick a category on step 1.',
        productsUnavailable: 'Some Pod Shop items from the original pod are out of stock or no longer listed, so they were left out.',
      },
      // "Pick This Venue for Pod" on Venue Details: the venue and a physical pod come chosen.
      pickedVenue: {
        title: 'A physical pod at {venue}',
        hint: 'Pick your category and club, then the space and the time to offer the venue.',
      },
      noOptions: 'No options available.',
      podTitleLabel: 'Pod title',
      // mWeb only — the native title field carries no placeholder.
      podTitlePlaceholder: 'e.g. Downtown Runners Club',
      podTitleHint: 'What is this pod about? (3–120 characters)',
      podDescriptionLabel: 'Pod description',
      // mWeb only — the native description field carries no placeholder.
      podDescriptionPlaceholder: 'Describe the purpose, vibe, and what members can expect…',
      podDescriptionHint: 'Tell people what to expect — agenda, vibe, who it is for',
      // The cover media field. The two surfaces upload differently — mWeb opens
      // a dropzone over the shared MUI picker, native opens a phone/Pexels
      // sheet — so each names the controls it actually has.
      coverImageLabel: 'Cover image (at least one image)',
      addPodMedia: 'Add pod media',
      addMedia: 'Add media',
      removeMedia: 'Remove media',
      // mWeb only.
      uploadImage: 'Upload an image',
      uploadImageHint: 'Min 800×400px (JPG, PNG)',
      mediaAlt: 'Pod media',
      mediaMaxHint: 'That is the maximum of {max} — remove one to add another.',
      // Native only.
      addPhotosOrVideo: 'Add photos or a video',
      mediaAtMaximum: 'That is the maximum',
      removeOneToAdd: 'Remove one to add another',
      mediaMaxRemoveHint: 'Up to {max} — remove one to add another',
      cropAfterSelecting: 'Crop after selecting',
      uploadFormatsHint: '{formats} · up to {mb} MB · crop after selecting',
      // Chip lists: what the pod offers, its perks, its hashtags.
      offersLabel: 'What this pod offers',
      offersPlaceholder: 'e.g. Coaching, Snacks, Equipment',
      chipPlaceholder: 'Type and press Enter',
      // mWeb only — the native chip field has no helper line.
      chipMaxHint: 'Press Enter to add. Max {max}.',
      // Native only — its chips are pressable stacks and need their own name.
      removeTag: 'Remove {tag}',
      hashtagsLabel: 'Hashtags',
      hashtagsPlaceholder: 'Type a tag and press Enter',
      hashtagsHint: 'Press Enter, space or comma to add a tag.',
      optionalSettings: 'OPTIONAL SETTINGS',
      additionalInfoTitle: 'Additional Info',
      additionalInfoSubtitle: 'Rules, requirements, or what to bring.',
      perksTitle: 'Perks',
      perksSubtitle: 'Member benefits',
      // Native only — mWeb's perks chips sit under the card title, unlabelled.
      perksFieldLabel: 'Available perks',
      perksPlaceholder: 'e.g. Free parking, Goodies',
      summaryAdd: 'Add',
      summaryAdded: 'Added',
      summaryCount: '{count} added',
      podInfoLabel: 'Pod info / additional notes',
      // mWeb only — the native info field carries no helper line.
      podInfoHint: 'Logistics, what to bring, parking notes, etc.',
      // The optional Pod Reel — one short video, uploaded straight to ImageKit.
      podReel: 'Pod Reel',
      // The nudge that sits above the section. A reel is optional and the
      // card is collapsed, so the reason to bother has to be readable
      // WITHOUT opening it — it is dropped once a reel is on the pod.
      reelEngagementTitle: 'Want better engagement for your Pod?',
      reelEngagementBody:
        'Consider adding a Pod Reel to attract more users and increase visibility.',
      // Native only — its card carries a subtitle under the title.
      reelSubtitle: 'A short video shown in Explore.',
      reelCapHint:
        'Reel video shows in Explore while this pod is live. Optional — one video up to {max} MB.',
      reelUpload: 'Upload video',
      // mWeb only — native replaces a reel by removing it first.
      reelReplace: 'Replace video',
      // Native only — its upload target is a pressable stack.
      reelUploadAria: 'Upload a reel video',
      removeReel: 'Remove reel',
      // mWeb only — the native picker only offers videos, so the wrong file
      // type can never be chosen.
      reelNotVideo: 'Please pick a video file (MP4, MOV or WebM)',
      reelOverCap: 'That video is over {max}MB — pick a smaller reel.',
      // Native only — the OS asks for media permission before the picker opens.
      reelPermission: 'Media access is needed to upload a reel.',
      uploadFailed: 'Upload failed',
      uploading: 'Uploading…',
      compressing: 'Compressing…',
      uploadingPct: 'Uploading… {pct}%',
      compressingPct: 'Compressing… {pct}%',
      podMode: 'Pod mode',
      modePhysical: 'Physical',
      modeVirtual: 'Virtual',
      clubLabel: 'Club',
      // mWeb only — its club field is one autocomplete with a helper line.
      clubHint: 'Search and select the club this pod belongs to',
      // Native only — its club field is a search box over a chip list.
      clubSearchPlaceholder: 'Search your clubs',
      clubSearchAria: 'Search clubs',
      clubsEmpty: 'No clubs match your search.',
      // Under the club field: locked until a locality is picked, then its count.
      clubPickLocalityFirst: 'Pick a locality to see its clubs',
      clubsInLocality: {
        one: '{count} club in {locality}',
        other: '{count} clubs in {locality}',
      },
      // A club option read aloud: its name, then where it operates.
      clubOptionAria: '{club}, {place}',
      venueOne: '1 venue',
      venueMany: '{count} venues',
      viewClubDetails: 'View club details',
      closeClubDetails: 'Close club details',
      noDescription: 'No description yet.',
      // View club details: rating, WhatsApp chats and the admins' contacts.
      clubRatingsCount: {
        one: '{count} rating',
        other: '{count} ratings',
      },
      clubNoRatings: 'No ratings yet',
      clubAdmins: 'Club admins',
      clubDetailsLoadFailed: 'Could not load the club details. Please try again.',
      // Step 3 — Venue & Slot.
      selectVenue: 'Select venue',
      noVenues: 'No venues match this club yet — pick another club or go virtual.',
      upTo: 'Up to {capacity}',
      totalCapacity: 'Total capacity: {count}',
      spaceCapacity: 'Space & capacity',
      spaceHint: 'Pick a space — its capacity sets No. of spots. Slots show after this.',
      spaceOption: '{label} · {capacity} spots',
      // The host offers the venue a price for the window; the venue accepts,
      // rejects or counters it (mWeb and the native app share these).
      calendarLoadFailed: "Could not load this venue's availability. Please try again.",
      offer: {
        intro: 'Pick a time the venue is open, then offer it a price. The venue accepts, rejects or counters your offer; your pod goes live once you both agree.',
        title: 'Your offer to the venue',
        modelLabel: 'How you pay the venue',
        modelHint: 'Per guest, per hour, or one flat price',
        rateLabel: 'Amount you offer',
        rateHint:
          "The venue's price rules and fees are added. Its GST and Duncit's fee are inside this amount or added on top — the price below shows which.",
        // The quote card when the host asks for the venue free: no money, an answer still needed.
        freeQuote: 'Free venue: the venue is paid nothing for this booking. It still accepts or declines it, and free bookings cannot be countered.',
        model: {
          perGuest: 'Per guest',
          perHour: 'Per hour',
          flat: 'Flat price',
          free: 'Free venue',
        },
        rate: {
          perGuest: 'Amount per guest',
          perHour: 'Amount per hour',
          flat: 'Flat price for the booking',
        },
        // One line under the picker on how the chosen option pays the venue.
        help: {
          perGuest:
            'A minimum order value per person: the venue is paid this for every guest who comes, never for fewer than its minimum guests.',
          perHour: 'Paid for every hour you book.',
          flat: 'One fixed price for the whole booking.',
          free:
            "The venue gives this time for free — only for initiatives, promotions or approved campaigns. The venue still accepts or declines, and nobody counters.",
        },
      },
      bookingPets: 'Pets are coming (the venue may charge a pet fee)',
      bookingStart: 'Start time',
      bookingEnd: 'End time',
      bookingEndHint: 'Times the venue is free after your start',
      bookingNoEnd: 'No end time fits after this start. Please pick another start.',
      quoteTitle: 'Your offer, priced',
      quoteHint: 'Paid to the venue from the ticket money at settlement if it accepts. You pay nothing now.',
      quoteFailed: 'Could not price this offer. Please try another time.',
      quote: {
        basePax: '{pax} guests × {rate}',
        baseHour: '{hours} h × {rate}',
        baseSlot: 'Slot price',
        baseFlat: 'Venue price',
        ruleWeekday: 'Day price change',
        ruleDate: 'Date price change',
        ruleRange: 'Seasonal price change',
        cleaning: 'Cleaning fee',
        pets: 'Pet fee',
        taxes: 'GST ({pct}%)',
        duncitFee: 'Duncit fee ({pct}%)',
        // Parts the offered price already includes (venue-offer pricing switches).
        taxesIncluded: 'GST ({pct}%), included',
        duncitFeeIncluded: 'Duncit fee ({pct}%), included',
        venueReceives: 'Venue receives',
        includedTitle: 'Already in the total',
        total: 'Total venue cost',
        deposit: 'Refundable deposit {amount}, paid at the venue. It is not part of this total.',
      },
      // The closed / price line on each calendar tile (@duncit/utils bookingTileCaption).
      venueTerms: {
        ratePerGuest: '{price} / guest',
        ratePerHour: '{price} / hour',
        rateWithExtra: '{rate} {extra}',
        closed: 'Closed',
        closedHoliday: 'Holiday',
        closedBlocked: 'Blocked by the venue',
      },
      callVenue: 'Call Venue',
      getDirections: 'Get Directions',
      venueContact: 'Venue contact for follow-up',
      podWindow: 'Pod window from slot: {duration}',
      // The virtual branch of step 3 — there is no venue calendar to book, so
      // the schedule is entered by hand.
      meetingPlatform: 'Meeting platform',
      // mWeb only — the native platform field carries no helper line.
      meetingPlatformHint: 'Where attendees will join you',
      // The one option that is copy rather than a product name. Google Meet,
      // Zoom and Microsoft Teams are the same words in every language and are
      // supplied by @duncit/utils, not from here.
      meetingPlatformOther: 'Other (paste link manually)',
      meetingPlatformRequired: 'Choose where the meeting happens',
      // Step 3 reads differently for a virtual pod: there is no venue to pick,
      // only when it happens and what people join with.
      step3TitleVirtual: 'Meeting Time & Medium',
      step3SubtitleVirtual: 'Set when the session runs and where attendees join you.',
      meetingLink: 'Meeting link',
      meetingLinkHint: 'Attendees join through this link',
      meetingNotes: 'Meeting notes',
      startDateTime: 'Start date & time',
      endDateTime: 'End date & time',
      totalDuration: 'Total duration: {duration}',
      // Native only — mWeb schedules with MUI X's picker, which supplies its own
      // placeholder, calendar labels and confirm button.
      dateTimePlaceholder: '{format}',
      pickDateTime: 'Pick {label}',
      dayAria: 'Day {day}',
      timeHeading: 'TIME',
      hourAria: 'Hour {hour}',
      minuteAria: 'Minute {minute}',
      // The two halves of a 12-hour clock. Shown only when the admin's time
      // pattern counts hours 1–12; a 24-hour pattern hides the pair.
      am: 'AM',
      pm: 'PM',
      // Step 4 — Pricing & Publish.
      podTypeFree: 'Free',
      podTypePaid: 'Paid',
      freeCaption: 'No ticket charge',
      paidCaption: 'Charge per person',
      // A free pod — physical or virtual — has no price field and no earnings
      // panel: this card stands where they would be.
      freePodTitle: 'This pod is free',
      freePodBody:
        'People join without paying, and Duncit collects and pays nothing for this pod.',
      // Money, when the host asked the venue for the window free: Free is the only ticket.
      freeVenueTicket: 'Your venue booking is free, so this pod is free too. Free is the only ticket.',
      // Only for a free pod on a slot the venue charges for (never the host's
      // own venue): the venue's money is settled off the platform.
      freeVenueSettle:
        "Because this pod is free, Duncit will not pay the venue. You will need to settle the venue's charges with the venue directly.",
      // The same line when a club admin creates the pod for a host.
      freeVenueSettleClubAdmin:
        "Because this pod is free, Duncit will not pay the venue. The host will need to settle the venue's charges with the venue directly.",
      ticketPriceLabel: 'Ticket price (₹ per person)',
      ticketPricePlaceholder: 'Enter ticket price',
      ticketPriceHint: 'Gross ticket price, max 1999.',
      // The suggested-price ladder: the link beside the label, the modal it
      // opens, and one description per rung (cheapest first).
      suggestedPrice: 'Suggested Price',
      suggestedPricesTitle: 'Suggested Ticket Prices',
      whatYouGet: 'What You Get',
      suggestedPricesEmpty:
        'Set the number of spots first — suggestions need the pod size to project your earnings.',
      suggestedPricesError: 'Could not load suggested prices. Please try again.',
      suggestedPricesNote:
        'Choose an optimal ticket price for your Pod to maximize both participation and revenue.',
      priceTier1: 'Most affordable — the easiest price to fill every spot.',
      priceTier2: 'Balanced — a good mix of participation and earnings.',
      priceTier3: 'Better earnings — still comfortable for most guests.',
      priceTier4: 'Premium — fewer but more committed guests.',
      priceTier5: 'Best for high-value pods and exclusive experiences.',
      // A ₹0 projected payout, and a pod worth less than the venue slot it books
      // (the venue row's error) — also the NO_EARNINGS / VENUE_NOT_COVERED
      // copy when no ticket price works (viability, below).
      zeroEarningsTitle: 'No Earnings Generated',
      zeroEarningsBody:
        'Based on the current Ticket Price, your estimated earnings are ₹0 after applicable deductions. Please increase the Ticket Price to earn from this Pod.',
      venueShortfall:
        'Your venue price is greater than the total Pod value. Please increase the Ticket Price so that the total Pod value is equal to or greater than the Venue Price.',
      // Why the server would refuse this paid pod (PodEarningsProjection
      // .viability_reason), judged with every spot filled. NO_EARNINGS reuses
      // zeroEarningsTitle; a reason with no working price falls back to
      // zeroEarningsBody / venueShortfall. Create Pod stays off until a fresh
      // projection says the pod works.
      viability: {
        belowMinBusinessTitle: "Below the venue's minimum business",
        belowMinBusiness:
          "This venue's minimum business is {minimum}. With every spot filled, your ticket money minus Duncit's venue commission has to be more than that. Set the ticket price to at least {price}, or add spots.",
        belowMinBusinessNoPrice:
          "This venue's minimum business is {minimum}. With every spot filled, your ticket money minus Duncit's venue commission has to be more than that. Add spots or raise the ticket price.",
        venueNotCoveredTitle: 'The pod does not cover the venue',
        venueNotCovered:
          'With every spot filled, your ticket money is less than the venue costs. Set the ticket price to at least {price}.',
        noEarnings:
          'After any tax, fees, the venue and commissions you would earn nothing at this ticket price. Set it to at least {price} to earn from this pod.',
        checkFailed: "We couldn't check your earnings for this price. Check your connection and try again.",
        retry: 'Try again',
      },
      earningsEstimateNote:
        'This is an estimate based on the spots you set. When you complete the pod we recalculate it on the people who actually attended — your own spot is always free.',
      totalSpots: 'Total spots',
      spotsHint: 'Number of available tickets.',
      spotsFixedHint: 'Set by the venue space you picked.',
      spotsBoundsHint: 'This activity needs at least {min}, and the space you booked holds {max}.',
      spotsVenueHint: 'Pick {min} to {max} spots. This venue and space take up to {max} guests.',
      spotsSetOnVenueStep: 'Set with your venue booking. Go back a step to change it.',
      decreaseSpots: 'Decrease spots',
      increaseSpots: 'Increase spots',
      // The earnings panel. Every number on it is a server waterfall value —
      // only the words around them are copy.
      potentialEarnings: 'Potential earnings',
      // A venue offer is paid for at least the venue's minimum guests, so the
      // host's earnings read as a range: the fewest guests up to all the spots.
      earningsRange: {
        title: 'You could earn',
        hint: "From {min} guests, the fewest the venue is paid for, up to all {max} spots. At the low end the venue's cost at its minimum comes off.",
        lowWarning: 'With only {min} guests this pod would not cover the venue. You can still create it; fill more spots to earn.',
      },
      takeHome: 'Your take-home for the full pod',
      hostFreeNote:
        'Your spot is free — that is why the total calculation is based on the remaining available slots.',
      previewPrompt: 'Set a ticket price and the number of spots to preview your earnings.',
      hostOnlyPod: 'This pod only has your own spot, which is free. Add more spots to earn.',
      totalCollection: 'Total collection ({price} × {spots})',
      govtCharges: 'Govt. and other charges',
      totalDeductions: 'Total deductions',
      reconcileWarning:
        'These figures do not reconcile — refresh, or contact support if this persists.',
      formula: 'Formula: {formula}',
      youWillReceive: 'You will receive',
      payingPax: 'For {count} paying pax',
      shareOfCollection: '{pct}% of collection',
      totalCollectionLabel: 'Total Collection',
      minusTotalDeductions: '− Total Deductions',
      equalsYouWillReceive: '= You will receive',
      estimatesNote:
        "Estimates at today's rates — final settlement happens after the pod completes.",
      paymentTerms: 'Payment terms',
      // mWeb only — the native payment-terms field carries no helper line.
      paymentTermsHint: 'Refund policy, cancellation, tax info.',
      // Venue-side charges settled at the door — never part of the online price.
      placeCharges: 'Place charges',
      placeChargesHint:
        'Charges guests pay at the venue (entry, table, etc.). Say who pays each one.',
      chargeLabel: 'Label',
      chargeAmount: 'Amount (₹)',
      chargeNote: 'Note',
      chargeWhoPays: 'Who pays this charge?',
      chargeEveryone: 'Every guest must pay',
      chargeOnlyIfUsed: 'Only guests who use it',
      addCharge: 'Add charge',
      removeCharge: 'Remove charge',
      // Step 4's products block moved to the shared full-page picker, whose copy
      // is the `podProduct.*` namespace — the switch, the dropdown row and their
      // labels are gone with it.
      // The publish gate. The link must stay tappable inside the sentence, so
      // it is assembled from parts rather than one template with markup in it.
      termsLeadIn: 'I agree to the',
      termsLink: 'Organizer Terms of Service',
      termsTail: 'and confirm that I have the right to host this event at the selected venue.',
      termsAria: 'Agree to Organizer Terms of Service',
      // The native cover picker — the Tamagui twin of the MUI media picker,
      // which the app cannot import. mWeb renders the shared dialog instead, so
      // these are native-only.
      tabFromPhone: 'From phone',
      tabPexels: 'Pexels',
      chooseFromPhone: 'Choose from your phone',
      useSelectedImages: 'Use selected images',
      useThisImage: 'Use this image',
      useTheseCount: 'Use these {count}',
      selected: 'Selected',
      selectedCount: '{count} of {max}',
      firstIsCover: 'The first one is the cover.',
      pickUpTo: 'Pick up to {max} — from your phone, from Pexels, or both.',
      pickUpToFromPhone: 'Pick up to {max} from your phone.',
      searchPhotos: 'Search photos',
      searchPexels: 'Search Pexels',
      noPhotos: 'No photos matched. Try a different word.',
      loadMore: 'Load more',
      photoImportFailed: 'Could not add that photo',
      // Shown instead of the transport's own wording ("The request timed out"),
      // which tells the user what the network did rather than what they can do.
      photoSearchFailed: 'Could not load photos. Check your connection and search again.',
      photoCredit: 'Photo by {name} on Pexels',
      photoBy: 'Photo by {name}',
      pexelsNotice:
        'Photos provided by Pexels. Picked photos are copied into your own media library.',
      // Zod messages. They are copy like any other — the person who reads them
      // is the host filling the stepper in. The two surfaces hold a few fields
      // differently (mWeb keeps real Dates and numbers, native keeps text), so
      // a handful are rendered by one surface only.
      validation: {
        locationRequired: 'Select a location',
        categoryRequired: 'Select a category',
        titleShort: 'Title is too short',
        titleLong: 'Title is too long',
        clubRequired: 'Select a club',
        descriptionShort: 'Add a longer description',
        venueRequired: 'Select a venue',
        spaceRequired: 'Pick a space / capacity',
        slotRequired: 'Pick an available slot from the venue calendar',
        bookingRequired: 'Pick a date and time the venue is free',
        offerModelRequired: 'Pick how you will pay the venue',
        offerRateRequired: 'Enter the amount you offer the venue',
        meetingUrlRequired: 'Meeting link is required',
        meetingUrlInvalid: 'Meeting link must be valid',
        // mWeb only — its picker hands back a Date, so a blank one is the only
        // way the start can be wrong.
        startRequired: 'Start date/time required',
        startFuture: 'Start date/time must be in the future',
        // Pod Settings (or the host's own override): days before which the
        // calendar is disabled. The translator picks .one / .other from count.
        startTooSoon: {
          one: 'You can only create a Pod scheduled at least {count} day in advance from the current date.',
          other: 'You can only create a Pod scheduled at least {count} days in advance from the current date.',
        },
        endAfterStart: 'End must be after start',
        endMinDuration: 'End must be at least 30 minutes after the start',
        // A virtual pod has no slot to take its end from, and the end is what
        // closes the meeting link's attendance window.
        endRequiredVirtual: 'A virtual pod needs an end date and time',
        // Native only — its schedule is typed as text and must parse first.
        dateTimeFormat: 'Use the format {format}',
        // mWeb only — its pod type can be cleared, native's is always one of two.
        podTypeRequired: 'Select a pod type',
        podTypeInvalid: 'Select Free or Paid',
        freeVenueNeedsFreePod: 'A free venue booking is for a free pod. Pick Free.',
        freeAmountZero: 'Free pods must have amount 0',
        ticketPriceRequired: 'Enter a ticket price to continue',
        ticketPriceMin: 'Ticket price must be more than ₹0',
        // mWeb only — its amount and spots are numbers, so the wrong TYPE is
        // the failure; native holds them as text and checks the RANGE.
        amountNumber: 'Amount must be a number',
        spotsNumber: 'Spots must be a number',
        // Native only.
        amountRange: 'Amount must be 0–1999',
        spotsRange: 'Spots must be 0–10000',
        offersRequired: 'Add at least one thing this pod offers',
        // The product rules moved to `podProduct.*` with the picker: a row can
        // no longer exist without a product, so `podProduct.selectFirst` is the
        // one message left.
        // mWeb only — its quantity input can be emptied.
        quantityRequired: 'Quantity required',
        chargeLabelRequired: 'Label required',
        imageRequired: 'Add at least one image URL',
        termsRequired: 'Accept the Organizer Terms to publish',
      },
      free: 'Free',
    },
    // The waiting screen a host lands on after creating a pod whose venue slot
    // request is still PENDING — banner, pod summary, the venue's contact card
    // and the club-admin help card. mWeb and native render the SAME journey
    // (rule 27), so every key here serves both unless its comment says which.
    venueOffer: {
      title: 'Your offer to the venue',
      yourTerms: 'You offered {terms}',
      counterTerms: 'The venue asks {terms}',
      counterNote: 'Note from the venue: {note}',
      accept: 'Accept',
      reject: 'Reject',
      rejectTitle: "Reject the venue's price?",
      rejectMessage: 'The venue keeps the time free for others, and your pod goes back to you to pick another venue or time.',
      answerFailed: 'Could not send your answer. Please try again.',
      status: {
        sent: 'Waiting for the venue',
        countered: 'Venue countered',
        accepted: 'Accepted',
        declined: 'Declined',
      },
      terms: {
        perGuest: '{amount} per guest',
        perHour: '{amount} per hour',
        flat: '{amount} flat',
        free: 'Free venue',
      },
    },
    podPending: {
      title: 'Slot Request Sent',
      // Host Studio > Your pods > three dots — reopens this page for a pod the
      // host created earlier.
      menuItem: 'Slot Request Status',
      // The venue decides elsewhere, so the page carries its own way to ask
      // again: a button in the header and a pull-down over the content.
      refresh: 'Refresh',
      // The banner follows the venue's decision — amber while it is pending,
      // green once the slot is approved, red once it is declined.
      bannerTitle: 'Your Pod will go live once the venue accepts your slot request.',
      bannerBody:
        "We've sent your slot request to the venue. You'll be notified as soon as the venue approves or declines your request.",
      bannerApprovedTitle: 'Your slot is confirmed — this Pod is live.',
      bannerApprovedBody: 'People can book their spots now. Track them from Host Studio.',
      bannerDeclinedTitle: 'The venue declined your slot request.',
      bannerDeclinedBody:
        'Edit this pod to pick another venue or another slot, and send the request again.',
      bannerCounteredTitle: 'The venue sent a counter offer.',
      bannerCounteredBody: 'Answer it below, or choose a different venue.',
      bannerExpiredTitle: 'Your request was cancelled automatically.',
      bannerExpiredBody: 'The time ran out before a reply. Choose a venue and send it again.',
      loadFailed: 'This pod could not be loaded.',
      // The pod summary card's rows. A missing date reads mweb.podDetails.datePending.
      dateTime: 'Date & time',
      expectedEarnings: 'Expected earnings',
      location: 'Location',
      category: 'Category',
      currentStatus: 'Current status',
      statusAwaitingVenue: 'Awaiting venue approval',
      statusVenueDeclined: 'Venue declined your slot request',
      statusExpired: 'Cancelled: time ran out',
      statusLive: 'Live',
      // The venue card — the slot-decision badge and the venue's contact rows.
      approvalPending: 'Pending Approval',
      approvalApproved: 'Approved',
      approvalDeclined: 'Declined',
      approvalExpired: 'Timed out',
      contactPerson: 'Contact person',
      phone: 'Phone',
      whatsapp: 'WhatsApp',
      email: 'Email',
      address: 'Address',
      approvalStatus: 'Approval status',
      actionViewOnMap: 'View on Map',
      // The club-admin help card — its caption and the contact actions under it.
      clubAdminCaption: 'Need Help? Contact the Club Admin',
      actionCall: 'Call',
      actionMessage: 'Message',
      actionEmail: 'Email',
    },
    // The Follow button's three states. REQUESTED only ever appears on a
    // private profile, whose owner must accept before a follow exists.
    follow: {
      follow: 'Follow',
      requested: 'Requested',
      following: 'Following',
      accept: 'Accept',
      reject: 'Deny',
      accepted: 'Accepted',
      rejected: 'Denied',
      // Offered on any follow row where the viewer does not follow the other
      // person yet — beside Accept/Deny while a request is still open, on an
      // accepted one, and alone on "X started following you". The two follow
      // directions are separate edges, so this never answers their request.
      followBack: 'Follow Back',
      // Above Accept / Deny on a profile whose owner has an OPEN request
      // against the viewer — answered from the relationship itself, not only
      // from the notification about it.
      wantsToFollowYou: 'Wants to follow you',
    },
    // The attendance page (Host Studio > Your Pods > three dots > See Marked
    // Attendance, and the Club Admin's Mark Attendance section). Attendance is
    // what the host is PAID on, which is why the earnings note is not a
    // footnote here — an unmarked attendee is an unpaid seat.
    attendance: {
      pageTitle: 'Mark Attendance',
      menuItem: 'See Marked Attendance',
      summary: '{marked} of {total} attendees marked',
      bookingsSummary: '{marked} of {total} bookings',
      markedHeading: 'Attendance marked',
      unmarkedHeading: 'Not marked yet',
      emptyRoster: 'Nobody has booked this pod yet.',
      allMarked: 'Everyone on this pod is marked. Nothing left to do.',
      markButton: 'Mark Attendance',
      marking: 'Marking…',
      markedChip: 'Marked',
      notMarkedChip: 'Not marked',
      seats: 'Admits {count}',
      companionsNeeded: 'Add the other {count} on this booking at the door first.',
      markedBy: 'Marked by {name}',
      markedAt: 'Marked {when}',
      verifiedPhone: 'Verified {phone}',
      methodScan: 'Ticket scanned',
      methodManual: 'Marked by host',
      methodClubAdmin: 'Marked by Club Admin',
      methodAdmin: 'Marked by Duncit',
      methodVirtualJoin: 'Joined the meeting',
      scanCta: 'Scan Attendee Event Tickets',
      earningsTitle: 'Marking attendance is how you get paid',
      earningsBody:
        'Your earnings are calculated only from the attendees you mark. If someone came but is never marked, their seat is left out of your payout.',
      earningsBodyVirtual:
        'This pod is online, so there is no door to scan at. A member is marked present the moment they open the meeting link from the pod page during the pod — anyone who never opens it is left out of your payout unless you mark them by hand.',
      earningsTitleFree: 'Mark who came',
      earningsBodyFree:
        'This pod is free, so there is no payout. Marking attendance still records who came — it unlocks their Visited status, rating and feedback, and the pod can only be completed once at least one guest is marked present.',
      lockedCompletedTitle: 'Attendance is closed for this pod',
      lockedCompletedBody:
        'This pod is completed and its payout is already split, so attendance can no longer be changed. If somebody is missing, contact your Club Admin below.',
      lockedCancelledTitle: 'This pod was cancelled',
      lockedCancelledBody:
        'A cancelled pod has no attendance to record. Contact your Club Admin below if you think this is wrong.',
      lockedExpiredTitle: 'The time to complete this pod has passed',
      lockedExpiredBody:
        'This pod was never completed within the allowed window, so attendance can no longer be marked here and no earnings are paid for it. Your Club Admin can still record who came — contact them below.',
      deadlineTitle: 'Complete this pod before {when}',
      deadlineBody:
        'You have {hours} hours after a pod ends to mark everyone who came and complete it. Miss that and attendance closes, and this pod pays you nothing.',
      clubAdminTitle: 'Need help? Contact your Club Admin',
      clubAdminBody:
        'They can mark an attendee present after the fact — have the booking details ready.',
      clubAdminNone: 'This pod has no Club Admin assigned yet. Reach out to Duncit support.',
      contactEmail: 'Email',
      contactPhone: 'Call',
      contactWhatsapp: 'WhatsApp',
      retry: 'Try again',
      back: 'Back',
      // Verifying the person before a by-hand mark. The code is not actually
      // delivered yet, so the server hands back a test code and this copy tells
      // the host to type it — the flow is real, only the transport is not.
      otpTitle: 'Verify the attendee',
      otpBody:
        'Send {name} a one-time code and enter it here. Their name and number are verified before attendance can be marked.',
      otpName: 'Attendee name',
      otpExtension: 'Country code',
      otpPhone: 'Phone number',
      otpMediumLabel: 'Send the code by',
      otpMediumWhatsapp: 'WhatsApp',
      otpMediumSms: 'SMS',
      otpMediumRequired: 'Choose at least one way to send the code.',
      otpNameRequired: 'Enter the attendee name',
      otpExtensionInvalid: 'Enter a country code',
      otpPhoneInvalid: 'Enter a phone number — digits only, 6 to 15',
      otpSend: 'Send code',
      otpSending: 'Sending…',
      otpResend: 'Send again',
      otpCode: 'One-time code',
      otpCodeInvalid: 'Enter the 6-digit code',
      otpVerify: 'Verify',
      otpVerifying: 'Verifying…',
      otpVerified: 'Verified — you can mark this attendance now.',
      otpTestCode: 'Codes are not being delivered yet. Enter the test code {code}.',
      otpCancel: 'Cancel',
      // The Club Admin's two doors. They get two different calls — "I could not
      // scan them", and "the host forgot the whole pod, here are the names" —
      // so the board asks which one this is instead of assuming.
      chooseTitle: 'Mark {name} present',
      chooseBody:
        'A ticket scan is the strongest proof, so use it whenever you can. When you cannot, pick how you are marking this attendee.',
      chooseOtpTitle: 'Verify with a one-time code',
      chooseOtpBody:
        'Send the attendee a WhatsApp or SMS code and enter it back. The number that answers is recorded against their ticket.',
      chooseDirectTitle: 'Mark directly, no code',
      chooseDirectBody:
        'Use this when the host missed the pod and read you the attendees. Nothing is sent — you are vouching for the mark.',
      chooseCancel: 'Cancel',
      // The by-name mark as a door on the PAGE, not one hidden behind a row.
      // The call an admin actually gets is somebody standing in front of them
      // giving their NAME because the host never scanned them — so the page
      // takes a name rather than sending the admin hunting down a roster.
      directCta: 'Direct attendance mark',
      directTitle: 'Direct attendance mark',
      directBody:
        'Type the participant’s name and pick their booking. No one-time code is sent — you are vouching for the mark, so check who you are marking.',
      directSearchLabel: 'Participant name, phone or ticket code',
      directNoMatch:
        'No booking on this pod matches that. Check the spelling, or ask them for their ticket code.',
      // The direct mark. It exists for when proof cannot be produced, so the
      // warning is the only thing standing between it and a wrong payout.
      forceTitle: 'Mark attendance without a scan',
      forceWarning:
        'You are marking this person present without a ticket scan. Check their details or ask for valid proof first — a wrong mark changes what the host is paid.',
      forceConfirm: 'Yes, mark present',
      forceCancel: 'Cancel',
      // A multi-seat booking. The host would collect these at the door; an
      // admin is read whichever of them the host or the buyer remembers.
      forceCompanionsTitle: 'Who else did this booking bring?',
      forceCompanionsBody:
        'This booking admits {seats}. Add the {count} you were given a name for — leave a row blank if you were not told, the mark still goes through.',
      forceCompanionName: 'Name',
      forceCompanionPhone: 'Phone number (optional)',
    },
    // The door scanner: one ticket can admit a group, so the host is told how
    // many people that single QR lets in. The count itself is rendered as a
    // badge beside this copy, which is why neither string carries it.
    hostScan: {
      personOnTicket: 'person on this ticket',
      peopleOnTicket: 'people on this ticket',
      // Collecting the rest of the group. A multi-seat ticket is a number until
      // someone writes down who it covers, and the scan is the one moment they
      // are all standing there — so the ticket does not check in until they are.
      companionsTitle: 'Who else is coming in?',
      companionsBody: 'This ticket admits {seats}. Add the other {count} to mark attendance.',
      companionName: 'Name',
      companionPhone: 'Phone',
      // Proving a companion's own number, one person at a time. Optional by
      // design: a dead phone or a number abroad must never hold a group at the
      // door, so this records who was actually proved rather than gating them.
      companionExtension: 'Country code',
      companionVerifyCta: 'Verify on WhatsApp',
      companionOtpHint:
        'Optional. Send this number a code and type it back — one person at a time.',
      // Why the button is dead. Six digits into a mobile number is not a
      // number yet, and a number already on this ticket proves nobody new —
      // one WhatsApp answering once must not tick two seats.
      companionOtpIncomplete:
        'Enter the name and all 10 digits of the number to send a code.',
      companionOtpDuplicate:
        'Someone on this ticket already has this number. Every person needs their own.',
      companionVerified: 'Verified',
      // A proved number is settled: changing it would keep the tick and lose
      // what it was proof of.
      companionLocked: 'Verified — this number cannot be changed.',
      companionOtpBlocked: 'Finish verifying the person above first.',
      companionOtpFailed: 'Could not send the code. Try again.',
      companionsSubmit: 'Mark attendance',
      companionsIncomplete: 'Fill in every name and phone number.',
      companionsHeading: 'Person {index}',
      // Both fields are required, and the form says so rather than only
      // objecting after a failed submit.
      fieldRequired: 'Required',
      nameInvalid: 'Enter the name',
      phoneInvalid: 'Enter a phone number — digits only, 6 to 15',
      // The confirmation. A scan that only swaps one line of text reads as
      // "nothing happened", which is exactly how this was reported.
      attendanceMarked: 'Attendance marked',
      attendanceMarkedOne: '{name} is checked in.',
      attendanceMarkedGroup: '{name} and {count} more are checked in.',
      alreadyMarked: 'Already checked in',
      // The buyer's chip while the rest of the group is still being collected —
      // the old copy said "Marked present" before anyone actually was.
      notMarkedYet: 'Not checked in yet',
      // Heading for the green-tick roster of everyone this ticket let in.
      checkedInList: 'Checked in on this ticket',
      confirmDone: 'Done',
    },
    // Editing a pod runs the same AI content check publishing does. This heads
    // the list of rules an edit broke; each line under it is the server's own
    // explanation, so only the heading is translated here.
    /**
     * The host's pod dialogs — @duncit/host-pod-actions. The menu on a pod row
     * and the four dialogs it opens (scan, complete, edit, cancel), plus the
     * edit-and-resubmit flow for a venue-declined pod.
     */
    // The settlement waterfall in the HOST's voice, on the screen where they
    // complete their own pod. `shell.hostShare` below must stay word-for-word
    // identical — the same component draws both.
    hostShare: {
      customerPaid: 'Customer Paid',
      duncitRevenue: 'Duncit revenue',
      expired:
        'The window to complete this pod has closed, so your share of it is nil. Completing it still pays the venue, the club admin and any product sellers as usual.',
      gst: '− GST ({pct}%)',
      platformFee: '− Platform Fee ({pct}%)',
      pool: 'Pool',
      previewHint: 'Enter a bill to preview your share.',
      venueReceives: 'Venue receives',
      venueSlotPrice: 'Agreed venue booking',
      youReceive: 'You receive',
      title: 'Your share (credited to your wallet once Finance approves)',
      shortfall:
        "The venue's booked price is more than this pod took at the door. The venue is paid in full and your share is nil — it is never taken back from you.",
      // A FREE pod moves no money on the platform: every money surface shows
      // this label instead of figures (host projection, settlement, earnings).
      freePod: 'Free pod',
      freeNote:
        'Nobody pays to join a free pod, so there is no payout. The host settles any venue charges directly with the venue.',
      freeCompleted: 'Pod completed.',
      freeCompleteHint:
        'This pod’s photos and videos are the ones added on the Upload Pod Media page — yours and your guests’. It is a free pod, so completing it pays nothing out.',
      // Under the venue's side of the settlement when its booking was priced with
      // Duncit's fee inside (venue-offer pricing switches). `shell.hostShare` says the same.
      venueFeeIncluded:
        'This booking’s price already includes Duncit’s fee, so the fee comes out of the agreed amount and out of any extra charges — the venue is paid the rest.',
    },
    // The venue's final bill at Complete Pod — @duncit/utils' venue-bill.ts.
    // `shell.venueBill` must stay word-for-word identical: the same builder
    // reads both, and the server stores one row per key path.
    venueBill: {
      title: 'Venue bill',
      // The bill is proof of the agreed amount (required on a paid venue pod);
      // anything the venue charged beyond it is entered as extra charges.
      billTotal: 'Venue final bill total',
      billTotalHint:
        "Upload the venue's final bill as proof. The venue is paid the agreed booking amount; add anything it charged beyond that below.",
      amountInvalid: 'Enter a valid bill amount',
      billRequired: "Enter the total on the venue's final bill",
      upload: 'Upload the venue bill',
      billUploadRequired: "Upload the venue's final bill",
      extra: 'Extra charges on the bill (optional)',
      extraHint:
        "Anything the venue charged beyond the agreed amount. Paid once Finance approves it against the bill, with Duncit's fee taken the way the booking was priced: inside the amount or on top.",
      extraInvalid: 'Enter the extra charges as an amount from 0 to 1000000',
      extraCharges: 'Extra charges',
      viewBill: 'View bill',
      attendees: 'Total attendees',
      attendeesValue: '{attended} of {booked} seats',
      // A booking priced per guest is paid for the people who came, never fewer than its minimum.
      paidGuests: 'Guests the venue is paid for',
      paidGuestsValue: '{count} (at least {min})',
      slotPrice: 'Agreed booking amount',
      finalBill: 'Final bill uploaded',
      noBill: 'None',
      venueTotal: 'Venue total',
      venueTotalWithSlot: 'Venue total (agreed amount + bill)',
      pax: 'Guests the venue charged for (optional)',
      paxHint: 'Used only when the booking is priced per guest. Leave empty to count everyone booked.',
      paxInvalid: 'Enter a whole number of guests from 0 to 10000',
      overtimeHours: 'Overtime hours (optional)',
      overtimeHint: 'Hours the pod ran past its slot. Charged only if the venue set an overtime rate.',
      overtimeInvalid: 'Enter hours from 0 to 48',
      sentToFinance:
        'Pod completed. The payouts are with Finance and reach each wallet once approved.',
    },
    hostPodActions: {
      menuTooltip: 'Pod actions',
      menuAria: 'Actions for {title}',
      scanTickets: 'Scan attendee event tickets',
      amendClosed: 'This pod has ended — it can no longer be edited, re-hosted or cancelled.',
      hostAgain: 'Host again',
      hostAgainHint: 'Start a new pod with this one’s details',
      hostAgainFailed: 'Could not copy this pod. Please try again.',
      scanClosed: 'This pod has ended — tickets can no longer be scanned.',
      scanNotOpen: 'Scanning opens {minutes} minutes before the pod starts.',
      completePod: 'Complete pod',
      completeNotOpen: 'Complete pod opens {minutes} minutes before the pod ends.',
      editPod: 'Edit pod',
      cancelPod: 'Cancel pod',
      close: 'Close',
      cancel: 'Cancel',
      saving: 'Saving…',
      saveChanges: 'Save changes',
      fieldTitle: 'Title',
      fieldDescription: 'Description',
      fieldMedia: 'Media',
      titleTooShort: 'Title is too short',
      titleTooLong: 'Title is too long',
      descriptionTooShort: 'Add a longer description',
      imageRequired: 'Add at least one image URL',
      resubmitTitle: 'Edit & resubmit pod',
      resubmitHint:
        'Select a different venue or choose a different time slot — your booking request is sent to the venue again when you resubmit. Your pod is kept, no new pod is created.',
      resubmitting: 'Resubmitting…',
      resubmitCta: 'Resubmit request',
      resubmitTitleLengthHint: '3–120 characters',
      resubmitDescriptionLengthHint: 'At least 10 characters',
      venue: 'Venue',
      venueHint: 'Pick the venue to request',
      completeHint:
        'This pod’s photos and videos are the ones added on the Upload Pod Media page — yours and your guests’. Your payout is credited to your wallet once Finance approves the completion.',
      podMedia: 'Pod Media',
      completing: 'Completing…',
      cancelIntro: 'You are cancelling {title}. This cannot be undone.',
      cancelNoOthers: 'No one else has joined this pod — it will be cancelled immediately.',
      // Count-driven copy: the translator picks .one or .other from `count`.
      cancelOthers: {
        one: '{count} other attendee joined this pod.',
        other: '{count} other attendees joined this pod.',
      },
      cancelRefund: {
        one: 'Cancelling initiates a refund of {amount} across {count} payment (logged in the Finance portal). All attendees will be emailed.',
        other: 'Cancelling initiates a refund of {amount} across {count} payments (logged in the Finance portal). All attendees will be emailed.',
      },
      cancelEmailOnly: 'All attendees will be emailed about the cancellation.',
      reason: 'Reason',
      reasonRequired: 'Select a reason',
      // The reason dropdown. The VALUE stored on the pod stays the English
      // the server's own list uses; only the wording shown is translated.
      cancelReasons: {
        eventCancelled: 'Event cancelled',
        venueUnavailable: 'Venue unavailable',
        lowAttendance: 'Low attendance',
        rescheduling: 'Rescheduling',
        other: 'Other',
      },
      note: 'Note',
      noteHint: 'Shared with attendees in the cancellation email.',
      noteTooLong: 'Keep the note under 500 characters',
      noteRequired: 'Please describe the reason',
      keepPod: 'Keep pod',
      cancelling: 'Cancelling…',
      initiateRefunds: 'Initiate refunds & cancel',
      pasteTicketCode: 'Or paste the ticket code',
      scanFrameHint: 'Hold the attendee’s ticket QR inside the frame.',
      checkCode: 'Check',
      venueRequired: 'Select a venue',
      slotRequired: 'Select a time slot',
      // The offer to a new venue on resubmitting a venue-rejected pod.
      offerEnd: 'End time',
      offerEndHint: 'Times the venue is free after your start',
      offerNoEnd: 'No end time fits after this start. Pick another start.',
      offerModelLabel: 'How you pay the venue',
      offerModelPerGuest: 'Per guest',
      offerModelPerHour: 'Per hour',
      offerModelFlat: 'Flat price',
      offerModelFree: 'Free venue',
      offerRateLabel: 'Amount you offer (₹)',
      offerModelRequired: 'Pick how you will pay the venue',
      offerRateRequired: 'Enter the amount you offer the venue',
      scanTitle: 'Scan attendee tickets',
      scanChecking: 'Checking the ticket…',
      // The completion dialog's roster — who the payout below was computed from.
      rosterNoneScanned:
        "Nobody has been scanned in yet, so this pod would settle at zero. Scan each guest's ticket to record who turned up.",
      rosterUnmarkedNote: 'Not marked yet — their seats are not part of the payout below.',
      rosterEmpty: 'Nobody booked this pod.',
    },
    /**
     * The onboarding-meeting dialogs in @duncit/earn — reschedule and cancel,
     * rendered on mWeb's /earn page and in the Partners console.
     */
    earnMeeting: {
      cancelTitle: 'Cancel this meeting?',
      cancelBody:
        'Your onboarding meeting will be cancelled and the slot freed. You can book a new one anytime.',
      cancelReasonLabel: 'Reason for cancelling',
      cancelReasonHint: 'Tell our onboarding team why you’re cancelling.',
      keepMeeting: 'Keep meeting',
      cancelling: 'Cancelling…',
      cancelCta: 'Cancel meeting',
      cancelFailed: 'Could not cancel — please try again.',
      rescheduleTitle: 'Reschedule your onboarding meeting',
      currentlyBooked: 'Currently booked for {when}. You can reschedule once.',
      noSlots: 'No slots are open right now — please check back soon.',
      movingFromTo: 'Moving from {from} to {to}.',
      rescheduleReasonLabel: 'Reason for rescheduling',
      rescheduleReasonHint: 'Tell our onboarding team why you’re moving the meeting.',
      close: 'Close',
      moving: 'Moving…',
      moveCta: 'Move to this slot',
      pickSlot: 'Please pick an available slot.',
      rescheduleFailed: 'Could not reschedule — please try again.',
      rescheduleUsed: 'You have already used your one-time reschedule option.',
      reasonRequired: 'Please tell us a reason.',
      reasonTooLong: 'Keep the reason under 500 characters.',
      // Word-for-word the shared chip's label; this namespace carries its own
      // row because @duncit/earn takes no dependency on @duncit/ai-monitoring.
      aiMonitoring: 'AI Monitoring',
    },
    hostPodEdit: {
      contentCheck: 'Content check',
      // Flexible pod count — the spots control inside the host's Edit Pod dialog.
      spotsVenueHint:
        'The space this pod booked holds {capacity} people. {taken} seats are already taken.',
      spotsFreeHint: 'At least {min} spots. {taken} seats are already taken.',
      spotsIncreaseOnly:
        'A live pod’s spots can only be increased — ask your Club Admin to reduce them.',
    },
    // The slot picker's copy. @duncit/slots renders the same two steps on
    // every surface, so `shell.slots` below must stay word-for-word identical —
    // they are written out rather than shared through a const because the
    // key-verification gate parses this file statically and cannot follow a
    // spread. The server stores one row per key path, so the two namespaces
    // cannot collapse into one.
    slots: {
      date: 'Date',
      hint: "From the venue's availability calendar — the slot sets the pod's date & time.",
      availableSlots: 'Available slots',
      free: 'Free',
      today: 'Today',
      tomorrow: 'Tomorrow',
      loading: 'Loading available slots…',
      empty: 'No open slots right now. Try another venue or check back later.',
      emptyDay: 'No slots on this day. Pick another date.',
      previousMonth: 'Previous month',
      nextMonth: 'Next month',
      pickVenueFirst: 'Select a venue first to see its available slots.',
      currentlyBooked: 'Currently booked for this pod',
      wholeVenue: 'Whole venue',
      wholeDay: 'Whole day',
      // Onboarding meetings render the same calendar, but a booked slot stays
      // visible-and-disabled instead of disappearing, so they get their own hint.
      meetingHint: 'Greyed-out slots are already booked.',
      meetingRescheduleHint:
        'Greyed-out slots are booked; your current slot is marked and can’t be re-selected.',
      current: 'current',
    },
    /**
     * The shared error module (@duncit/errors) — what a failed server
     * operation says, and the report button beside it. mWeb + native twins.
     */
    issue: {
      fallback: 'Something went wrong. Please try again.',
      report: 'Report issue',
      reporting: 'Reporting…',
      reported: 'Reported — thank you.',
    },
    // Duncit Coins — the loyalty balance shown in User mode only. Placeholders
    // are deliberately NOT named `count`: the translator overwrites that var
    // with its own plural counter, so `{coins}` is what actually renders.
    coin: {
      title: 'Duncit Coin',
      sidebarCaption: 'Earn {pct}% back when you join pods',
      balanceLabel: 'Coin balance',
      lifetimeLabel: 'Lifetime earned',
      rateNote:
        'You earn {pct}% back as Duncit Coins when you join a pod, and {shopPct}% on shop orders. 1 coin = {symbol}1.',
      // Stated only when Finance is actually paying it — "You earn 0 Duncit
      // Coins" is a promise of nothing, which is worse than saying nothing.
      feedbackRateNote: 'You earn {coins} Duncit Coins on your Attended Pod Feedback.',
      historyTitle: 'Transaction history',
      historyEmpty: 'No coin activity yet. Rewards from your payments will show up here.',
      earned: 'Earned',
      redeemed: 'Redeemed',
      // Coin expiry. Every grant carries its own date; the balance card names
      // the soonest batch to lapse, and each earned row says how long it lasts.
      expired: 'Expired',
      validTill: 'Valid till {date}',
      nextExpiry: '{coins} coins expire on {date}',
      loadError: 'Could not load your Duncit Coins. Please try again.',
      // The rules of coins and of the round-off, in small print (coinTerms in @duncit/utils).
      terms: {
        owner: 'Duncit gives you these coins and sets the rules for them. Hosts, venues and brands do not.',
        use: 'Use coins to pay for pod bookings and Pod Shop orders. Each coin takes one rupee off the bill.',
        expiry: 'Coins that expire show their last day in your history. The coins that expire soonest are used first.',
        roundUp: 'Your bill is rounded up to the next whole rupee before coins are used. This adds less than one rupee, shown as “Round off”.',
        refund: 'If you cancel a booking paid with coins, coins come back with the same deduction as money.',
      },
      checkoutTitle: 'Duncit Coins',
      checkoutAvailable: '{coins} coins available',
      checkoutApply: 'Use coins',
      checkoutRemove: 'Remove',
      checkoutApplied: '{coins} coins applied',
      checkoutNone: 'You have no Duncit Coins to redeem yet.',
      // The three coin facts every bill states, in the breakdown itself rather
      // than only on the gold row: what this purchase spends, what is left
      // after it, and what it pays back. The earn line is a PREVIEW at the
      // current rate — the server grants on the amount actually charged.
      checkoutUsed: 'Coins used',
      checkoutRemaining: 'Coins remaining',
      checkoutEarning: 'Coins you will earn',
      // Coins move the other way on a backout: the booking paid with them, so
      // giving the seat up gives them back — less the SAME deduction the cash
      // refund takes, which is why the percentage is named in the line.
      refundCoins: 'Coins refunded',
      refundCoinsEstimate: '+{coins} Duncit Coins back, after the same {pct}% deduction.',
      // One ledger row in full: mWeb /duncit-coin/:txnId and the app's
      // DuncitCoinTransaction screen. The detail* labels are the facts
      // @duncit/utils coinTransactionFacts lists; the support* lines are the
      // ticket coinSupportDraft prefills, quoting those same facts.
      detailTitle: 'Transaction details',
      detailType: 'Type',
      detailCoins: 'Coins',
      detailDate: 'Date and time',
      detailBalanceAfter: 'Balance after',
      detailValidTill: 'Valid till',
      detailEarnedOn: 'Earned on',
      detailEarnedOnValue: '{symbol}{amount} payment at {pct}%',
      detailReason: 'Description',
      detailPaymentRef: 'Payment reference',
      detailReference: 'Transaction ID',
      notFoundTitle: 'We could not find this transaction',
      notFoundBody: 'It may be older than your recent history, or the link may be out of date.',
      backToCoins: 'Back to Duncit Coin',
      retry: 'Try again',
      needHelp: 'Something wrong with this transaction?',
      getHelp: 'Contact support',
      supportSubject: 'Duncit Coin: {label} {coins}',
      supportIntro: 'I need help with this Duncit Coin transaction:',
    },
    // The Leaderboard — five boards (Users, Hosts, Club Admins, Venues,
    // Brands), each ranking a different way of showing up for the platform.
    // mWeb and the native app render the SAME journey (rule 27). Point values
    // are never written into copy — they come from `leaderboardConfig`, so an
    // admin edit changes what every surface promises without a release.
    // Placeholders are deliberately NOT named `count` except where a real
    // count is passed: the translator injects its own plural counter there.
    leaderboard: {
      title: 'Leaderboard',
      sidebarLabel: 'View Rankings',
      yourPoints: 'Your points',
      yourRank: 'Rank #{rank}',
      notRanked: 'Not ranked yet',
      notRankedHint: 'Earn your first points to appear on this board.',
      participantsOne: '1 participant in this window',
      participantsMany: '{count} participants in this window',
      pointsShort: 'pts',
      periodMonth: 'This month',
      periodYear: 'This year',
      periodAll: 'All time',
      tabUser: 'Users',
      tabHost: 'Hosts',
      tabClubAdmin: 'Club Admins',
      tabVenue: 'Venues',
      tabBrand: 'Brands',
      emptyBoard: 'No points on this board yet — be the first!',
      loadError: 'The leaderboard could not be loaded. Please try again.',
      howToTitle: 'How to increase your points',
      howToSubtitle: 'Every action below adds points the moment it succeeds.',
      earnJoin: 'Join a pod successfully',
      earnHost: 'Host a pod to completion',
      earnClubAdmin: 'A pod of your club completes',
      earnVenue: 'A pod completes at your venue',
      earnBrand: 'Sell a product from your brand',
      earnPoints: '+{points} pts',
      rewardsTitle: 'Rewards',
      rewardsSubtitle: 'Finish the window inside a rank range to win.',
      rewardsMonthly: 'End of month',
      rewardsYearly: 'End of year',
      rewardRankOne: 'Rank #{from}',
      rewardRankRange: 'Ranks #{from}–#{to}',
      rewardsEmpty: 'Rewards for this board will be announced soon.',
      anonymous: 'Duncit member',
    },
    // Membership — mWeb and native render the SAME screen (rule 27), so every
    // key here is used by BOTH. The tiers, their prices and every comparison
    // row come from Admin > Membership; nothing here quotes a price or a
    // benefit, so editing the catalogue never leaves this copy lying.
    membership: {
      title: 'Membership',
      sidebarLabel: 'See the plans',
      comingSoon: 'Coming soon',
      heading: 'Membership is on its way',
      subheading:
        'Four tiers, built around the one thing that is actually scarce on Duncit — a spot in the pod you want. Here is what each one is shaping up to include.',
      compareTitle: 'Compare the plans',
      compareHint: 'Scroll sideways to see every tier.',
      benefitColumn: 'Benefit',
      included: 'Included',
      notIncluded: 'Not included',
      ctaDisabledHint: 'Plans are not on sale yet.',
      footnote: '* Fair-use limits apply. Every price and benefit here is provisional.',
      notifyTitle: 'Want to know the moment it opens?',
      notifyBody:
        'We will email you when membership goes live — and you will get first pick of the launch tiers.',
      notifyEmailLabel: 'Your email',
      notifyEmailHint: 'Taken from your profile. Change it in Manage Account.',
      notifyCta: 'Notify me',
      notifySubmitting: 'Signing you up…',
      notifyDone: 'You are on the list',
      notifyDoneBody: 'We will email you as soon as membership opens.',
      notifyError: 'We could not sign you up. Please try again.',
      notifyNoEmail: 'Add an email address to your profile first.',
      loadError: 'Membership plans could not be loaded. Please try again.',
      empty: 'Membership plans will be announced soon.',
    },
    // Gift Cards — mWeb and native render the SAME screens (rule 27), so every
    // key here is used by BOTH. Amounts, validity and the category themes come
    // from the server (Loyalty > Virtual Gift Cards + the category tree); nothing here
    // quotes a number, so a policy change never leaves this copy lying.
    giftCards: {
      title: 'Gift Cards',
      sidebarBuyLabel: 'Buy a gift card',
      sidebarBuyCaption: 'By email, or printed and delivered',
      sidebarRedeemLabel: 'Redeem a gift card',
      sidebarRedeemCaption: 'Turn a code into Duncit Coins',
      // Buy page
      buyTitle: 'Buy a gift card',
      buySubtitle: 'Pick a theme, choose an amount, and send it to someone — or keep it for yourself.',
      themeHeading: 'Pick a theme',
      themeShop: 'Pod Shop',
      themeSuper: 'Super categories',
      themeCategory: 'Categories',
      themeSub: 'Sub categories',
      shopTheme: 'Pod Shop',
      shopThemeCaption: 'One card for everything in the shop',
      amountHeading: 'Choose an amount',
      customAmountLabel: 'Custom amount',
      amountRangeHint: 'Between {min} and {max}',
      forHeading: 'Who is it for?',
      forMyself: 'For myself',
      forSomeone: 'Send as a gift',
      recipientEmailLabel: 'Recipient email',
      recipientEmailHint: 'The card and its code are emailed here.',
      recipientNameLabel: 'Recipient name',
      messageLabel: 'Personal message',
      messageHint: 'Printed on the card and in the email (optional).',
      continueCta: 'Continue to payment',
      loadError: 'Gift cards could not be loaded. Please try again.',
      unavailable: 'Gift cards are not available right now. Please check back soon.',
      // Quantity, delivery and the total (one card design, any number of cards)
      quantityHeading: 'How many cards?',
      quantityLabel: 'Number of cards',
      quantityHint: 'Each card is worth the amount above — up to {max} in one order.',
      quantityLess: 'One card fewer',
      quantityMore: 'One card more',
      quantityRange: 'Choose between 1 and {max} cards.',
      messageMax: 'Keep the message to {max} characters.',
      deliveryHeading: 'How should the cards arrive?',
      deliveryDigital: 'By email',
      deliveryPhysical: 'Printed card',
      deliveryDigitalHint: 'Each card and its code is emailed — instantly.',
      deliveryPhysicalHint: 'Printed scratch cards, delivered by courier. Delivery is {fee} per order, however many cards.',
      physicalUnavailable: 'Printed cards are not available right now.',
      printedForHeading: 'Who are the printed cards for?',
      totalCards: '{n} × {amount}',
      totalDelivery: 'Delivery',
      // Checkout (one card design, quantity, delivery)
      checkoutFor: 'For: {who}',
      checkoutPrinted: 'Printed cards, delivered by courier',
      checkoutNotePrinted: 'Cards are charged at face value; the delivery fee is charged once for the whole order.',
      deliveryAddressTitle: 'Deliver to',
      deliveryAddressHint: 'Where the courier brings the printed cards.',
      successPrintedBody: 'Your order is confirmed. We will print the cards and send them by courier — follow it in Orders.',
      viewMyOrders: 'View my orders',
      // Orders and tracking
      ordersTab: 'Orders',
      ordersEmpty: 'No gift card orders yet.',
      ordersLoadError: 'Your orders could not be loaded. Please try again.',
      orderLine: '{n} × {amount} · {delivery}',
      orderTitle: 'Order {order}',
      orderNotFound: 'This order could not be found.',
      orderLiveHint: 'This page updates by itself while your order is on its way.',
      sentTo: 'Sent to',
      trackingTitle: 'Delivery',
      deliverTo: 'Deliver to',
      courier: 'Courier',
      trackingNumber: 'Tracking number',
      expectedDelivery: 'Expected delivery',
      notShippedYet: 'Your cards are being printed. Courier details appear here once they ship.',
      paymentPending: 'Awaiting payment',
      paymentPaid: 'Paid',
      paymentFailed: 'Payment failed',
      paymentRefunded: 'Refunded',
      orderStatusPending: 'Not started',
      orderStatusProcessing: 'Being prepared',
      orderStatusPrinted: 'Printed',
      orderStatusPacked: 'Packed for the courier',
      orderStatusShipped: 'On its way',
      orderStatusOutForDelivery: 'Out for delivery',
      orderStatusDelivered: 'Delivered',
      orderStatusAttemptFailed: 'Delivery attempt failed',
      orderStatusReturning: 'Returning to us',
      orderStatusReturned: 'Returned to us',
      orderStatusLost: 'Lost in transit',
      orderStatusCancelled: 'Cancelled',
      orderStatusFailed: 'Failed',
      stepPlaced: 'Placed',
      stepPaid: 'Paid',
      stepEmailed: 'Emailed',
      stepPrinted: 'Printed',
      stepShipped: 'Shipped',
      stepOutForDelivery: 'Out for delivery',
      stepDelivered: 'Delivered',
      // My cards
      myCardsTab: 'My cards',
      buyTab: 'Buy',
      myCardsEmpty: 'No gift cards yet. Buy one, or redeem a code someone sent you.',
      giftedHeading: 'Gifted by you',
      statusActive: 'Active',
      statusRedeemed: 'Redeemed',
      statusExpired: 'Expired',
      validUntil: 'Valid until {date}',
      copyCode: 'Copy code',
      codeCopied: 'Code copied',
      flipCard: 'Flip card',
      cardFront: 'Front of the gift card',
      cardBack: 'Back of the gift card',
      forAnyPod: 'For any pod on Duncit',
      coinsNoteValid: 'Turns into Duncit Coins. Valid for {months} months.',
      wordmark: 'duncit',
      podQuestion: 'What is a pod?',
      podDefinition: 'A small or mid-size event where people gather: workshops, games, music and more.',
      scratchHere: 'Scratch here for your code',
      scratchAfterBuy: 'Buy it, then scratch here',
      sealedOrdered: 'Your code stays hidden until the card reaches you',
      revealCode: 'Reveal code',
      seeBack: 'Tap the card to see the back',
      seeFront: 'Tap to see the front',
      coinsNote: 'Turns into Duncit Coins.',
      shareCard: 'Share',
      shareMessage: '{sender} sent you a Duncit gift card of {amount}! Redeem it here:',
      // Checkout
      checkoutTitle: 'Gift card checkout',
      checkoutTheme: 'Theme',
      checkoutAmount: 'Gift card value',
      checkoutRecipient: 'Recipient',
      checkoutSelf: 'Yourself',
      checkoutTotal: 'Total to pay',
      checkoutNote: 'Gift cards are charged at face value — no fees on top.',
      payCta: 'Pay {amount}',
      successTitle: 'Gift card purchased!',
      successSelfBody: 'Your card and its code have been emailed to you. Redeem it any time from Gift Cards > Redeem.',
      successGiftBody: 'The card and its code have been emailed to {email}. You can also share the link yourself.',
      // The processing backdrop and the failure dialog are the SHARED checkout
      // components, which carry their own copy — only the retry message below
      // is the gift card's own.
      failureBody: 'Nothing was charged. Please try again.',
      viewMyCards: 'View my cards',
      // Redeem page
      redeemTitle: 'Redeem a gift card',
      redeemSubtitle: 'Enter the code from your email or link — the full value lands in your Duncit Coins.',
      codeLabel: 'Gift card code',
      codeHint: 'Looks like XXXX-XXXX-XXXX-XXXX',
      checkCta: 'Check card',
      redeemCta: 'Redeem into coins',
      redeemSuccessTitle: 'Coins added!',
      redeemSuccessBody: '{coins} coins were added to your balance. You now hold {balance} coins.',
      redeemAlreadyBody: 'This card was already redeemed into your coins.',
      goToCoins: 'See my coins',
      redeemError: 'This code could not be redeemed. Check it and try again.',
      // Redeem page — the two ways in: the emailed code above, or a printed
      // card's number plus the passcode under its scratch panel. Success reuses
      // the redeemSuccess* lines; each physicalError* is one server refusal
      // (`extensions.reason`), so none of them quotes a limit or a duration.
      redeemModeLabel: 'How to redeem',
      redeemModeCode: 'Gift card code',
      redeemModePhysical: 'Physical card',
      physicalIntro: 'Enter the number printed on your card and the passcode under its scratch panel.',
      cardNumberLabel: 'Card number',
      cardNumberHint: 'The 9-digit number printed on the card',
      cardNumberPlaceholder: 'XXXXXXXXX',
      passcodeLabel: 'Passcode',
      passcodeHint: 'Scratch the panel to reveal the 16-digit passcode',
      passcodePlaceholder: 'XXXX-XXXX-XXXX-XXXX',
      cardNumberRequired: 'Enter the card number',
      cardNumberInvalid: 'Enter the 9-digit number printed on the card',
      passcodeRequired: 'Enter the passcode',
      passcodeInvalid: 'Enter all 16 digits of the passcode',
      physicalErrorInvalidFormat: 'Check the card number and passcode — one of them is not complete.',
      physicalErrorMismatch: 'That card number and passcode do not match. Check both and try again.',
      physicalErrorLocked: 'Too many wrong tries. Redeeming physical cards is paused for now — please try again later.',
      physicalErrorVoid: 'This gift card has been cancelled and can no longer be redeemed.',
      physicalErrorOtherAccount: 'This gift card is linked to a different Duncit account.',
      physicalErrorAlreadyRedeemed: 'This gift card has already been redeemed.',
      physicalErrorExpired: 'This gift card has expired and can no longer be redeemed.',
      // Claim page (opened from the shared link)
      claimFrom: 'From {sender}',
      claimExpiredBody: 'This gift card expired before it was redeemed.',
      claimRedeemedBody: 'This gift card has already been redeemed.',
      // How it works — the instructions block on the buy and redeem pages
      howTitle: 'How gift cards work',
      howStep1: 'Choose an amount and how many cards, then pay — by email, or printed and delivered by courier.',
      howStep2: 'Emailed cards arrive with their code, and you can share the link too. Printed cards carry a number and a scratch-off passcode. Follow every order in Orders.',
      howStep3: 'Whoever holds the code redeems it once, and the full value is added to their Duncit Coins instantly.',
      howStep4: 'Coins pay for pod bookings and Pod Shop orders at checkout — 1 coin = 1 rupee.',
      howNote: 'A card can be redeemed once, by one person, before its expiry date. Anyone with the code can redeem it, so share it only with the person it is for.',
    },
    // Refer & Earn — mWeb and native render the SAME screen (rule 27), so every
    // key here is used by BOTH unless its comment says otherwise. The reward and
    // the shared message itself come from Finance > Referrals; nothing here
    // quotes a number, so a rate change never leaves this copy lying.
    // The member's discount codes, and the timed offers running right now.
    coupons: {
      title: 'Coupons',
      running: 'Running offers',
      yours: 'Your coupons',
      off: '{pct}% off',
      minOrder: 'On orders of {amount} or more',
      validTill: 'Valid till {date}',
      endsIn: 'Ends in',
      copy: 'Copy code',
      copyCode: 'Copy code {code}',
      copied: '{code} copied',
      copyFailed: 'Could not copy the code. Type it in at checkout.',
      howToUse: 'Enter the code at checkout.',
      empty: 'No coupons right now. Offers we send you show up here.',
      loadError: 'Could not load your coupons. Please try again.',
      retry: 'Try again',
    },
    referral: {
      title: 'Refer & Earn',
      subtitle: 'Share your code, bring friends to Duncit',
      yourCode: 'YOUR CODE',
      copyCode: 'Copy code',
      copyLink: 'Copy link',
      codeCopied: 'Code copied',
      linkCopied: 'Link copied',
      // Native only — its share sheet hands the message to another app.
      share: 'Share',
      // Both sides earn, so the sentence says both. {coins} is the configured rate.
      bothEarn: 'You and your friend each earn {coins} Duncit Coins',
      referredBy: 'You were referred by {name}',
      friendsTitle: 'Friends you referred',
      friendsCount: 'Friends you referred ({count})',
      empty: 'No referrals yet — share your code to get started.',
      newMember: 'New member',
      loadError: 'Could not load your referral details. Please try again.',
      // The signup field, and the step Google signup lands on — the only two
      // places a code can be entered now that Refer & Earn no longer takes one.
      codeLabel: 'Referral code',
      codeOptional: 'Referral code (optional)',
      codePlaceholder: 'DUN-XXXXXX',
      codeHint: 'Have a friend’s code? You both earn Duncit Coins.',
      promptTitle: 'Got a referral code?',
      promptBodyPlain: 'Enter it now and you both earn Duncit Coins. You can only do this once.',
      apply: 'Apply code',
      applying: 'Applying…',
      skip: 'Skip for now',
      applied: 'Referral code applied',
      validation: {
        codePattern: 'Enter a code like DUN-XXXXXX',
      },
    },
    // Wallet — the role-wise Minimum Withdrawal Amount configured in Finance >
    // Withdrawals > Withdrawal Settings. The server decides eligibility and
    // sends the applicable floor on `myWallet`; these keys only word it, so
    // mWeb and native say the same thing about the same number.
    wallet: {
      availableBalance: 'Available balance',
      withdrawals: 'Withdrawals',
      transactions: 'Transactions',
      minimumHint: 'Minimum withdrawal {amount}.',
      minimumBlocked: 'You need at least {amount} in your wallet to withdraw.',
      accountHolderName: 'Account holder name',
      accountNumber: 'Account number',
      amount: 'Amount',
      amountMax: 'Amount (max {max})',
      couldNotRequestTheWithdrawal: 'Could not request the withdrawal',
      enterAccountNumber: 'Enter account number',
      enterAnAmount: 'Enter an amount',
      enterIfscCode: 'Enter IFSC code',
      enterYourUpiId: 'Enter your UPI ID',
      ifscCode: 'IFSC code',
      maxAmount: 'Max {max}',
      minimumAmount: 'Minimum {min}',
      noWithdrawalsYet: 'No withdrawals yet.',
      payoutMethod: 'Payout method',
      requesting: 'Requesting…',
      requestWithdrawal: 'Request withdrawal',
      upiId: 'UPI ID',
      withdraw: 'Withdraw',
      withdrawFromWallet: 'Withdraw from wallet',
      yourPodPayoutsWillShowUp: 'Your pod payouts will show up here.',
      // The payout cycle under the balance, by the wallet's payout_mode.
      payoutImmediate: 'Paid immediately after approval',
      payoutWeekly: 'Paid on the weekly payout cycle',
      payoutMonthEnd: 'Paid at month end',
      nextCycle: 'Next cycle {date}',
    },
    // The pod sections of the two partner studios: Venue Studio's "Pods hosted
    // on your Venue" and Club Studio's "Your Pods". ONE namespace because both
    // sections show the same figures over the same row shape (VenuePod and
    // ClubPod are field-for-field twins) — only the four scope words differ, so
    // mWeb and native render identical sentences from identical keys (rule 27).
    studioPods: {
      // Club Studio's screen/page title. Venue Studio already has its own.
      clubStudio: 'Club Studio',
      venueTitle: 'Pods hosted on your Venue',
      venueSubtitle: 'Every pod booked at your venues — newest first.',
      venueEmpty: 'No pods have been booked at your venue yet.',
      // Venues these pods are spread across — NOT every venue the owner has
      // listed (Venue Studio already counts those separately), so the word is
      // "booked" rather than a second, contradictory "Venues".
      venues: 'Venues booked',
      clubTitle: 'Your Pods',
      clubSubtitle: 'Every pod across the clubs you administer — newest first.',
      clubEmpty: 'No pods in your clubs yet.',
      clubs: 'Clubs',
      // The figures strip.
      total: 'Total pods',
      spotsFilled: 'Spots filled',
      fillRate: '{pct}% full',
      attendees: 'Attendees',
      nextPod: 'Next pod',
      noneScheduled: 'None scheduled',
      // Collected money. Only the club query exposes it, so the venue strip
      // simply ends without this tile.
      collected: 'Collected',
      // The four lifecycle buckets — the state chip on a row AND the count
      // tiles in the strip, so a chip and its tile can never disagree.
      bucketUpcoming: 'Upcoming',
      bucketLive: 'Live now',
      bucketPast: 'Past',
      bucketCancelled: 'Cancelled',
      // Pods really completed (submitted or settled) — a part of "Past", which
      // also holds the ones whose end time merely passed.
      eventsConducted: 'Events conducted',
      // One line under each event figure (the Partner console and Venue Studio).
      eventsConductedHint: 'Events completed at your venue',
      eventsUpcomingHint: 'Confirmed events that have not started',
      eventsLiveHint: 'Confirmed events running right now',
      // The chip on a pod Duncit staff marked as a test: listed, never counted.
      testEvent: 'Test event',
      // One pod row.
      hosts: 'Hosts',
      hostsNone: 'No host assigned',
      spots: 'Spots',
      people: 'People',
      ticket: 'Ticket',
      // Seats actually marked present, against seats booked. It is its own
      // figure because it is the one the host's payout is computed from — a
      // full pod nobody marked pays nothing.
      attended: 'Attended',
      attendedNone: 'Not marked',
      // The list is capped server-side while the figures count every pod.
      showingLatest: 'Showing the latest {pods} pods — the figures above count them all.',
      error: 'Could not load these pods. Please try again.',
      retry: 'Try again',
    },
    // The Venues discovery list. Its location bar opens the SAME picker the
    // header uses, so mWeb and native say the same thing about it (rule 27).
    venues: {
      locationIn: 'Venues in {city}',
      // No location applied yet — the server then returns every public venue.
      locationAll: 'Venues from all locations',
      change: 'Change',
      changeAria: 'Change location',
      images: 'Images',
      searchVenues: 'Search venues',
      searchVenuesByNameTypeOr: 'Search venues by name, type or area',
      mapPreview: 'Map preview',
      loadFailed: 'Could not load venues — please try again.',
      empty: 'No venues found here yet — try another search or category.',
      // The venue card and the venue page chips.
      capacity: '{capacity} capacity',
      podCount: {
        one: '{count} pod',
        other: '{count} pods',
      },
      // The Venues list: the heading over the cards and a card's seat count.
      upTo: 'Up to {capacity}',
      inCity: 'Venues in {city}',
      venueCount: {
        one: '{count} venue',
        other: '{count} venues',
      },
    },
    // "Normal Pod or Auto Pod?" — the same question the portals ask under
    // shell.podKind, word-for-word (rule 27: mWeb and native share this).
    podKind: {
      newPodCta: 'New Pod',
      title: 'What kind of pod?',
      subtitle: 'This decides who fills in the venue, the host and the club.',
      normalTitle: 'Normal Pod',
      normalDesc:
        'You pick the club, the venue slot and the host yourself, and the pod is scheduled the moment you save it.',
      autoTitle: 'Auto Pod',
      autoDesc:
        'You write the pod only. A venue accepts it with one of its own slots, a host assigns themselves and a club claims it — then it goes live by itself.',
      dismiss: 'Cancel',
    },
    // Auto Pods — an admin writes the pod, then a venue, a host and a club
    // admin each enrol in it. One namespace for mWeb AND native (rule 27), and
    // the portals mirror it word-for-word under shell.autoPods.
    autoPods: {
      venueTitle: 'Auto Pods for your venue',
      hostTitle: 'Auto Pods to host',
      clubTitle: 'Auto Pods for your club',
      // The three enrolments, shown as ticks on every card: amber until that
      // partner enrols, green once they have.
      tickVenue: 'Venue Enroll',
      tickHost: 'Host Enroll',
      tickClubAdmin: 'Club Admin Enroll',
      tickPending: 'Pending',
      tickDone: 'Enrolled',
      needsAction: 'Needs your action',
      claimedByYou: 'You enrolled',
      acceptCta: 'Accept & set a time',
      assignMyselfCta: 'Assign Myself',
      claimForClubCta: 'Claim for my club',
      pickVenue: 'Which venue?',
      pickSlot: 'Pick a slot',
      pickClub: 'Which club?',
      confirmAccept: 'Accept this Auto Pod?',
      // Enrolments happen in any order, so the body names "the others" rather
      // than a fixed sequence.
      confirmAcceptAnyOrder:
        'Your venue is booked for this pod straight away, at the time and price you set. It goes live once everyone else has enrolled too.',
      confirmAssign: 'Host this Auto Pod?',
      confirmAssignClubNext:
        'You become the host of this pod. It goes live once the Club Admin accepts it.',
      confirmClaim: 'Claim this Auto Pod?',
      confirmClaimBody: 'The pod is created under this club as soon as everyone has enrolled.',
      priceLabel: 'Ticket',
      spotsLabel: 'Spots',
      expectedEarnings: 'You could earn {amount}',
      waitingVenue: 'Waiting for a venue to accept',
      waitingHost: 'Waiting for a host',
      waitingClub: 'Waiting for a club admin',
      waitingFor: 'Waiting for {roles}',
      roleVenue: 'a venue',
      roleHost: 'a host',
      roleClub: 'a club admin',
      // The filters at the top of every queue page, and the card's city line.
      locationLabel: 'Location',
      allLocations: 'All cities',
      changeLocation: 'Change',
      categoryLabel: 'Category',
      allCategories: 'All my categories',
      noHostCategories: 'You are not an approved host in any category yet.',
      // The Club Admin's "New Auto Pod" editor, opened from their club's pods.
      // Word-for-word the portals' shell.autoPods copy (rule 27).
      newTitle: 'New Auto Pod',
      clubEyebrow: 'Club Admin · {club}',
      backToClubPods: 'Back to pods',
      clubHint:
        'You do not pick a venue or a host — the first of each to enrol takes it. This Auto Pod is already claimed for {club}, so no other club can take it, and it is pinned to the club’s city.',
      clubCategoryMissing:
        'This club has no category yet. Set one under Edit Club Details before opening an Auto Pod.',
      openedAnyOrder: 'Auto Pod opened — venues, hosts and club admins can now enrol.',
      pinnedTo: 'In {city}',
      unpinned: 'Any city — the first partner to enrol sets it',
      virtualPod: 'Virtual pod — no venue needed',
      // The venue queue: which of the owner's venues is looking, and its
      // category (the offers shown are the ones THAT venue could take).
      venueLabel: 'Venue',
      noVenues: 'Add an approved venue to be offered Auto Pods.',
      venueCategory: 'Category: {path}',
      venueCategoriesMany: 'Categories: {paths}',
      noVenueCategory: 'This venue has no category yet — set one under Manage venue to be offered Auto Pods.',
      pickVenueFirst: 'Pick a venue at the top first.',
      // Every card's live countdown to the offer being released — Pod Settings decides the windows.
      expiresIn: 'Expires in {hours}h {minutes}m {seconds}s',
      // The slot picker.
      slotWindow: 'Free slots in the next {days} days, nearest first.',
      potentialEarning: 'You earn {amount} from this slot, after Duncit’s deductions.',
      slotNotViable: 'The pod cannot cover this slot’s price.',
      acceptingWith: 'Accepting with {venue}',
      // The heading over what this partner already enrolled in. Enrolment runs
      // venue → host → club admin, so the club admin's is the final list.
      assignedVenue: 'Assigned slot',
      assignedHost: 'Assigned Auto Pods',
      assignedClub: 'Final assigned Auto Pods',
      // Taking an enrolment back — the warning is the product's own sentence.
      withdrawCta: 'Cancel Auto Pod',
      withdrawTitle: 'Cancel this Auto Pod?',
      withdrawWarning:
        'This Auto Pod is dependent on multiple resources. Please make sure your profile health may be impacted if you cancel this Auto Pod.',
      withdrawPenalty: 'Cancelling deducts {points} Account Health points.',
      withdrawConfirm: 'Yes, cancel',
      withdrawn: 'You have cancelled this Auto Pod. It is back on the list for others.',
      // The host's numbers on the offer, and what they add up to after every deduction.
      ticketPrice: 'Ticket price',
      spotsField: 'Number of spots',
      spotsRange: 'Between {min} and {max} spots.',
      projectionTitle: 'Your potential earning',
      projectionHost: 'You earn {amount}',
      projectionVenue: 'Venue: {amount}',
      projectionClub: 'Club admin: {amount}',
      projectionFees: 'Duncit fee and any tax: {amount}',
      projectionNotViable: 'At this price you would earn nothing — raise the ticket price or the number of spots.',
      pickLocationFirst: 'Select your city at the top first — this pod takes its city from you.',
      willPinTo: 'This pod will be set to {city}.',
      noVenueInCity: 'None of your venues is in {city}.',
      noClubInCity: 'None of your clubs is in {city}.',
      // Every card wears its mode; the template carries no price, so until a
      // host sets one the card says who will.
      modePhysical: 'Physical',
      modeVirtual: 'Virtual',
      pricedByHost: 'Ticket price and spots are set by the host who takes it.',
      // A virtual offer has no venue to fix its window: the host brings the
      // meeting link and the dates when they assign themselves.
      meetingHint: 'You run this pod online — set where members join and when it happens.',
      meetingPlatform: 'Meeting platform',
      meetingPlatformOther: 'Other',
      meetingLink: 'Meeting link',
      meetingStart: 'Start date & time',
      meetingEnd: 'End date & time',
      liveNow: 'Live',
      viewPod: 'View pod',
      cancelled: 'Cancelled',
      expired: 'Expired',
      // Someone else won the race for this offer.
      claimedElsewhere: 'Someone else took this Auto Pod first.',
      dismiss: 'Cancel',
      emptyVenue: 'No Auto Pods are waiting for a venue right now.',
      emptyHost: 'No Auto Pods need a host right now.',
      emptyClub: 'No Auto Pods need a club right now.',
      noSlots: 'This venue has no free slots. Add availability first.',
      addAvailability: 'Add availability',
      loadFailed: 'Could not load Auto Pods. Please try again.',
      retry: 'Try again',
      // The potential-earnings calculator each queue card can open. The venue's
      // lists its spaces and prices each one itself; the host's runs the same
      // Step 4 waterfall Create a Pod does.
      viewDetails: 'View details',
      viewEarningsCta: 'View Potential Earnings',
      earningsTitle: 'Potential Earnings',
      earningsSpacesHint:
        'Enter a ticket price for a space to see what this pod could take there.',
      earningsSpaceCapacity: 'Capacity: {capacity}',
      earningsWholeVenue: 'Whole venue',
      earningsNoSpaces: 'Add a space with a capacity to this venue to see its potential earnings.',
      earningsFormula: 'Potential Earnings (Ticket Price × Slots): {price} × {capacity} = {total}',
      earningsTotalSpots: 'Total Spots Allowed at Venue: {spots}',
      earningsAddPrice: 'Add Ticket Price',
      earningsPricePositive: 'Enter a ticket price above zero.',
      earningsEnterPrice: 'Enter a ticket price to see what you could earn.',
      earningsUnknown: 'You could earn',
      close: 'Close',
      closeAria: 'Close potential earnings',
    },
    accountEdit: {
      // The bio's limit is the server's, from @duncit/forms' PROFILE_BIO_MAX_LENGTH,
      // so mWeb and native hint and refuse at the same length (rule 27).
      bioHint: 'Up to {max} characters',
      discardChanges: 'Discard changes',
      enterCity: 'Enter city',
      // Gender and Pet Owner single-selects; options from @duncit/utils (rule 27).
      gender: {
        label: 'Gender',
        placeholder: 'Select gender',
        male: 'Male',
        female: 'Female',
        other: 'Other',
      },
      petOwner: {
        label: 'Pet Owner',
        placeholder: 'Select an option',
        yes: 'Yes',
        no: 'No',
      },
      nextMonth: 'Next month',
      previousMonth: 'Previous month',
      selectCountry: 'Select country',
      selectState: 'Select state',
      typeAYear: 'Type a year',
      // The character rule is the same PERSON_NAME from @duncit/regex that
      // signup runs, so a profile edit cannot save a name signup would have
      // rejected. mWeb and native render these identically (rule 27).
      validation: {
        bioTooLong: 'Bio must be {max} characters or fewer',
        firstNameRequired: 'First name is required',
        nameTooLong: 'Names must be {max} characters or fewer',
        linkLabelRequired: 'Label is required',
        linkLabelTooLong: 'Label must be {max} characters or fewer',
        linkUrlRequired: 'URL is required',
        linkUrlInvalid: 'Enter a valid URL',
        linksMax: 'Add up to {max} links',
        firstNamePattern: 'First name can use letters, spaces, apostrophes and periods only',
        lastNamePattern: 'Last name can use letters, spaces, apostrophes and periods only',
      },
    },
    addressBook: {
      addressBook: 'Address Book',
      editAddress: 'Edit address',
      saveHint: 'Save delivery addresses here to pick them quickly at checkout.',
      editNamed: 'Edit {label}',
      deleteNamed: 'Delete {label}',
    },
    ads: {
      learnMore: 'Learn more',
      sponsored: 'Sponsored',
    },
    appHeader: {
      changeCityOrZone: 'Change city or zone',
      notifications: 'Notifications',
      searchLocalityOrPinCode: 'Search locality or PIN code',
      searchPods: 'Search pods',
      userDataNotLoaded: 'User data not loaded',
    },
    badges: {
      badgeDetails: 'Badge details',
      // The Badges section — every badge the platform publishes, each one
      // stating its GOAL and the WINDOW that goal has to happen in, plus how
      // far along the member is. mWeb and native render the same list from the
      // same `@duncit/utils` vocabulary (rules 27/40), and the profile shows
      // the achieved ones underneath the followers row.
      title: 'Badges',
      sidebarLabel: 'Badges',
      intro:
        'Every badge below states its goal and the window it has to happen in. Reach the goal and the badge unlocks on your profile.',
      goalLabel: 'Goal',
      timelineLabel: 'Unlock timeline',
      achieved: 'Achieved',
      locked: 'Locked',
      achievedOn: 'Achieved on {date}',
      progressLabel: 'Progress',
      progressValue: '{current} / {target}',
      summary: '{unlocked} of {total} unlocked',
      unlockedCount: '{unlocked} unlocked',
      empty: 'No badges have been published yet. Check back soon.',
      loadError: 'Your badges could not be loaded. Please try again.',
      profileEmpty:
        'No badges yet — join pods, bring a friend along and explore new categories to start unlocking them.',
      viewAll: 'View all badges',
      // One goal line per condition. {target} is the badge's threshold —
      // deliberately not named `count`, which the translator reserves for its
      // own plural counter and would blank out here.
      goalPodJoin: 'Join {target} pods',
      goalPodHost: 'Host {target} pods',
      goalClubJoin: 'Join pods in {target} different clubs',
      goalPodReferral: 'Bring {target} friends into pods',
      goalPodAttend: 'Attend {target} pods',
      goalCategoryAttend: 'Attend {target} pods in this category',
      goalPlusOne: 'Bring a +1 along to {target} pods',
      goalDistinctCategory: 'Attend pods across {target} different categories',
      goalMonthlyAttend: 'Attend {target} pods inside one calendar month',
      goalRoleGranted: 'Get approved as a Duncit partner',
      goalManual: 'Awarded by the Duncit team',
      windowLifetime: 'Counts everything since you joined Duncit',
      windowCalendarMonth: 'Must all happen inside one calendar month',
      windowOnApproval: 'Unlocks the moment your application is approved',
    },
    beClubAdmin: {
      beAClubAdmin: 'Be a Club Admin',
      runADuncitClubAndManage: 'Run a Duncit club and manage its pods and members.',
    },
    becomeHost: {
      beAHost: 'Be a host',
      startHostingPodsAndBringPeople: 'Start hosting pods and bring people together.',
    },
    callback: {
      // Under the reason box: a typed reason is screened by AI on submit.
      aiMonitoring: 'AI Monitoring',
      callbackRequestedWeWillReachYou: 'Callback requested. We will reach you shortly.',
      callNow: 'Call now',
      requestCallback: 'Request callback',
    },
    changePassword: {
      confirmNewPassword: 'Confirm new password',
      createANewPassword: 'Create a new password',
      currentPassword: 'Current password',
      enterYourCurrentPassword: 'Enter your current password',
      // Step one, in the two shapes it takes. The Google-signup account has no
      // current password to ask for, so the emailed code is the whole proof.
      currentPasswordStepHint: 'Enter your current password and we’ll email you a one-time code.',
      createStepHint: 'We’ll email you a one-time code to confirm it’s you, then you can set your password.',
      otpSentToYourEmail: 'OTP sent to your email.',
      mustDifferFromCurrent: 'New password must be different from your current password',
      newPassword: 'New password',
      reEnterNewPassword: 'Re-enter new password',
    },
    chat: {
      chatMessage: 'Chat message',
      emoji: 'Emoji',
      previousPods: 'Previous Pods',
      upcomingPods: 'Upcoming Pods',
      tabPods: 'Pods',
      tabClubs: 'Clubs',
      podsEmpty: "You haven't joined any pods yet. Join or host a pod to start chatting with attendees.",
      podsNoMatch: 'No chats match your filters.',
      searchClubs: 'Search chats by club name',
      clubsEmpty: 'Join a club to chat with its members.',
      clubsNoMatch: 'No club chats match your search.',
      noMessagesYet: 'No messages yet. Say hello!',
      lastPhoto: 'Photo',
      lastSticker: 'Sticker',
      clubChat: 'Club chat',
      // The chat list's preview of the newest line, by its sender's first name.
      lastLineBy: '{name}: {line}',
      openChat: 'Open chat',
      podChat: 'Pod chat',
      podChatLocked: 'Book a spot to join the pod chat.',
      // A pod that is over: its chat takes no new lines from anyone.
      podChatEnded: 'Chat closed when the pod ended',
      noMessagesEnded: 'No messages were sent in this chat.',
      liveNow: 'Live now',
      messageCount: {
        one: '{count} message',
        other: '{count} messages',
      },
      joinRoom: 'Join the room',
      showEarlier: 'Show earlier messages',
      previewFailed: 'The chat could not load.',
      previewRetry: 'Try again',
    },
    // Shown just before a booking when the member already holds a spot on a pod
    // at the same time. mWeb and the native app share these.
    bookingClash: {
      title: {
        one: 'You already have a pod at this time',
        other: 'You already have {count} pods at this time',
      },
      intro: 'This booking overlaps with the pod(s) below that you have already booked:',
      advice:
        'We recommend freeing your spot on the clashing pod first. That keeps the spot open for someone who can make it, and keeps Duncit healthy and fair for everyone. If you still want both, you can force book.',
      openPod: 'Open pod to free the spot',
      forceBook: 'Force book',
      cancelBooking: 'Cancel booking',
      when: '{start} to {end}',
    },
    chatRoom: {
      dismissError: 'Dismiss error',
      deletesOn: 'Messages in this chat are deleted on {date}.',
      deletesAfterDays: 'Messages older than {days} days are deleted.',
      messageActions: 'Message actions',
      react: 'React',
      deleteMessage: 'Delete message',
      editMessage: 'Edit message',
      edited: 'Edited',
      deleteFailed: 'Could not delete this message. Please try again.',
      connectionLost: 'Chat is not connected. Trying again…',
      sendFailed: 'Could not send your message. Please try again.',
      reactFailed: 'Could not add your reaction. Please try again.',
      reportMessage: 'Report message',
      openClub: 'Open club',
      joinToChat: 'Join this club to chat with its members.',
      ended: 'Ended',
      image: 'Image',
      photoAccessIsNeededToSend: 'Photo access is needed to send an image.',
      podDetailsAreUnavailableForThis: 'Pod details are unavailable for this chat.',
      // Day separators in the room, WhatsApp-style; older days use the admin date format.
      today: 'Today',
      yesterday: 'Yesterday',
      // Under the room's name in the header.
      clubHint: 'Club chat · tap to open club',
      podHint: 'Pod chat · tap to open pod',
      // The pill over the composer when messages arrive while the reader is scrolled up.
      newMessages: {
        one: '{count} new message',
        other: '{count} new messages',
      },
      // The bell at the top of a pod's, club's or support chat (chat-alerts chatMuteCopy).
      mute: {
        menu: 'Mute notifications',
        muted: 'Notifications muted',
        mutedUntil: 'Muted until {date}',
        unmute: 'Unmute',
        failed: 'Could not change notifications for this chat. Please try again.',
        eightHours: '8 hours',
        oneWeek: '1 week',
        always: 'Always',
      },
      // WhatsApp-style replies: the long-press row, the strip over the composer and the quote in a bubble.
      reply: {
        action: 'Reply',
        replyingTo: 'Replying to {name}',
        cancel: 'Cancel reply',
        deleted: 'This message was deleted',
        sticker: 'Sticker',
        showOriginal: 'Show the original message from {name}',
        you: 'You',
      },
      // The @ list over the composer and a highlighted mention in a bubble.
      mention: {
        suggestions: 'People to mention',
        openProfile: 'Open the profile of {name}',
      },
      // The in-app alert for a message in another room.
      alert: {
        open: 'Open',
        newMessageIn: 'New message in {title}',
      },
    },
    chats: {
      searchChats: 'Search chats',
      searchChatsByPodName: 'Search chats by pod name…',
      unread: {
        one: '{count} unread message',
        other: '{count} unread messages',
      },
    },
    chatsPage: {
      searchChatsByPodName: 'Search chats by pod name',
    },
    chatWithUs: {
      chatLiveWithAnAgent: 'Chat live with an agent',
    },
    clubDetails: {
      addAStoryToThisClub: 'Add a story to this club',
      commentOptional: 'Comment (optional)',
      next: 'Next',
      noPodsScheduledForThisClub: 'No pods scheduled for this club yet.',
      openImage: 'Open image',
      rateThisClub: 'Rate this Club',
      hosts: 'Hosts',
      viewAllClubMembers: 'View all club members',
      // The segment pills and the Pods Schedule rails (mWeb ClubSegments + ClubPodsScheduleSection, native twins).
      podsSchedule: 'Pods Schedule',
      clubMoments: 'Club Moments',
      faqs: 'FAQs',
      clubAdmins: 'Club Admins',
      happeningSoon: 'Happening soon',
      // The tabbed club page: the info card, the underline tabs and the bar under it.
      tabPods: 'Pods',
      tabMoments: 'Moments',
      tabAbout: 'About',
      whereWeMeet: 'Where we meet',
      locating: 'Locating…',
      showOnMap: 'Show {name} on the map',
      connect: 'Connect',
      clubChat: 'Club chat',
      friendsTitle: 'Friends in this club',
      meetsAt: {
        one: 'Meets at {count} venue',
        other: 'Meets at {count} venues',
      },
      members: {
        one: '{count} member',
        other: '{count} members',
      },
      friends: {
        one: '{count} friend',
        other: '{count} friends',
      },
      ratings: {
        one: '{count} rating',
        other: '{count} ratings',
      },
    },
    clubDetailsPage: {
      moments: 'Moments',
      stories: 'Stories',
      clubNotFound: 'Club not found.',
      following: 'Following {name}',
      unfollowed: 'Unfollowed {name}',
      followFailed: 'Could not update club follow',
      linkCopied: 'Link copied',
    },
    // A city that is not launched yet: its location-picker tile and the
    // launch waitlist page (mWeb CityLaunchView, native CityLaunchView) — four
    // full-height sections: the live count, then Host, Venue Partner and Club Admin.
    cityLaunch: {
      comingSoon: 'Coming soon',
      peopleIn: {
        one: '{count} person is in',
        other: '{count} people are in',
      },
      // The live-count section.
      tagline: 'Same city. New people.',
      headline: '{city}, are you in?',
      features: {
        conversations: 'Candid Conversations',
        friends: 'New Friends',
        plans: 'Spontaneous Plans',
        weekends: 'Better Weekends',
      },
      liveCount: 'Live count',
      peopleInFor: 'People are in for',
      launchGoal: "We'll launch once {target} people have added their names.",
      notifyCta: 'Join the waitlist!',
      signInCta: 'Sign in to get notified',
      // Asked as the name is added (CityLaunchLocationDialog on both apps);
      // the ✕ and the backdrop answer No.
      shareLocation: {
        title: 'Are you willing to share your current location?',
        yes: 'Yes',
        no: 'No',
      },
      trust: {
        circle: 'A bigger, kinder social circle',
        verified: 'Verified & safe community',
        events: 'City-based events & meetups',
      },
      footer: 'Be part of a more social {city}',
      addedTitle: 'Your name has been added',
      addedBody: "We'll notify you on WhatsApp when we launch in {city}.",
      shareFriends: 'Send this to your friends',
      shareText:
        'Duncit is coming to {city}! Share it with your friends and be among the first to experience Duncit when we launch: {url}',
      linkCopied: 'Link copied',
      joinWhatsapp: "Join {city}'s WhatsApp for launch updates",
      // The Host section.
      hostTagline: 'Same Interests. New Friends.',
      hostEyebrow: 'Host',
      hostTitle: 'Want to host your own Pods?',
      hostPoints: {
        people: 'Find your people',
        plans: 'Plan meet-ups',
        hobbies: 'Turn hobbies into real connections',
      },
      hostCardTitle: 'Hobbies hit different',
      hostBody:
        "Whether it's badminton, book clubs, coffee meetups or house parties — create a space for your people.",
      hostTrust: {
        verified: 'A safe & verified community',
        safePods: 'Safe Pods',
        friendships: 'Passions turn into friendships.',
      },
      // The Venue Partner section.
      venueTagline: 'Same people. New possibilities.',
      venueEyebrow: 'Venue partner',
      venueTitle: 'Turn your space into a community',
      venueBody: 'Host Pods for workshops, game nights and more at your cafe, studio, turf or ground.',
      venueStats: {
        footfalls: 'More Footfalls',
        communities: 'Engaged Communities',
        experiences: 'Memorable Experiences',
        growth: 'Growth Opportunities',
      },
      venueFooter: 'Good spaces bring good people together',
      // The Club Admin section. The keys keep their first-version `volunteer`
      // name (a reworded key keeps its key, rule 44); the copy is Club Admin's.
      volunteerTagline: 'Good People Brighter Days',
      volunteerEyebrow: 'Club Admin',
      volunteerTitle: 'Run your own Club.',
      volunteerBody: 'Manage and grow a community around what you love.',
      volunteerChips: {
        pods: 'Pods',
        interests: 'Interests',
        people: 'Real People',
      },
      volunteerStats: {
        pods: 'Manage Your Pods',
        members: 'Grow Your Members',
        engagement: 'Track Engagement',
      },
      volunteerFooter: 'Good people. Brighter days.',
      tellMeMore: 'Tell me more',
      needWhatsapp: 'Add your WhatsApp number to your profile so we can tell you when {city} launches.',
      goToProfile: 'Go to profile',
      subscribeFailed: 'Could not add your name. Please try again.',
      notFound: 'This city is not on Duncit.',
    },
    clubsPage: {
      noClubsFound: 'No clubs found.',
      // The club card's pill and its pod count (mWeb ClubListCard, native ClubCard).
      openClub: 'Open Club',
      podCount: {
        one: '{count} pod',
        other: '{count} pods',
      },
      // City cards and the locality sections inside one (mWeb ClubsPage, native ClubsScreen).
      clubCount: {
        one: '{count} club',
        other: '{count} clubs',
      },
      allCities: 'All cities',
      otherAreas: 'Other areas',
    },
    details: {
      closeBrand: 'Close brand',
      nextImage: 'Next image',
      openVenueDetails: 'Open venue details',
      previousImage: 'Previous image',
      showDistance: 'Show distance',
      clubHosts: 'Club Hosts',
    },
    earn: {
      addAShortReason: 'Add a short reason',
      cancelMeeting: 'Cancel meeting',
      cancelThisMeeting: 'Cancel this meeting?',
      earnWithDuncit: 'Earn with Duncit',
      keepMeeting: 'Keep meeting',
      moveToThisSlot: 'Move to this slot',
      pickAnAvailableSlot: 'Pick an available slot',
      pleaseTellUsWhyYouAre: 'Please tell us why you are rescheduling',
      pleaseTellUsWhyYouAre2: 'Please tell us why you are cancelling',
      rescheduleMeeting: 'Reschedule meeting',
      whyAreYouCancelling: 'Why are you cancelling?',
      whyAreYouRescheduling: 'Why are you rescheduling?',
      subtitle: 'Pick a way to start earning on Duncit.',
    },
    faqs: {
      searchFaqs: 'Search FAQs',
    },
    faqsPage: {
      helpful: 'Helpful',
      markedHelpful: 'You found this helpful',
      noFaqsMatchYourSearch: 'No FAQs match your search.',
      notReally: 'Not really',
      stillNeedHelp: 'Still need help?',
      stillNeedHelpBody:
        'Our support team is here to assist you with any questions or concerns. Start a chat with us for further assistance.',
    },
    feedback: {
      couldNotSendFeedbackPleaseTry: 'Could not send feedback. Please try again.',
    },
    followList: {
      connections: 'Connections',
      followers: 'Followers',
    },
    followPage: {
      followClubsToSeeTheirPosts: 'Follow clubs to see their posts here',
      followPeopleToSeeTheirPosts: 'Follow people to see their posts here',
      latestPostsFromYourClubsAnd: 'Latest posts from your clubs and people',
      people: 'People',
    },
    forceUpdateGate: {
      updateNow: 'Update now',
    },
    smallUpdateAppSection: {
      title: 'Update available',
      body: 'Version {version} is out with the latest fixes.',
      update: 'Update',
      updateHint: 'Opens the app store',
      dismiss: 'Close update message',
    },
    hostApply: {
      aFewQuickQuestionsBeforeYou: 'A few quick questions before you submit.',
      couldNotSubmitYourRequestPlease: 'Could not submit your request — please try again.',
      hostANewCategory: 'Host a new category',
      submit: 'Submit',
      // The success screen of @duncit/earn's HostApplyFlow — mWeb's and the
      // Partners portal's /host/apply (the native HostRequestSuccess reads the same words).
      requestSubmittedTitle: 'Your Request Has Been Submitted',
      requestSubmittedBody:
        "Thank you for expanding your hosting journey with Duncit. Our onboarding team will review your request for the new category and get in touch with you shortly. You'll receive updates through Notifications and Email.",
    },
    hostDashboard: {
      dashboard: 'Dashboard',
      pods: 'Pods',
      profileHealth: 'Profile health',
      viewProfileHealth: 'View profile health',
      // The Host Studio insight charts. mWeb draws them with @mui/x-charts and
      // the app with gifted-charts, but the labels come from @duncit/utils'
      // host-insights helpers so the two read identically (rule 27). They were
      // English literals inside both copies of that file before it was shared.
      insights: {
        rangeAll: 'All',
        rangeLastYear: 'Last Year ({year})',
        rangeCurrentYear: 'Current Year ({year})',
        rangePast6Months: 'Past 6 Months',
        rangePast3Months: 'Past 3 Months',
        titleAll: 'All Hosted Pods',
        descAll: 'Your complete Pod hosting history.',
        titleYear: 'Pods Hosted in {year}',
        descYear: 'Your hosted Pods during {year}.',
        titlePast6: 'Pods Hosted in Past 6 Months',
        descPast6: 'Your hosted Pods over the last 6 months.',
        titlePast3: 'Pods Hosted in Past 3 Months',
        descPast3: 'Your hosted Pods over the last 3 months.',
        statusUpcoming: 'Upcoming',
        statusOngoing: 'Ongoing',
        statusCompleted: 'Completed',
        statusCancelled: 'Cancelled',
        statTotalPods: 'Total pods',
        statTotalEarned: 'Total earned',
        statTotalGuests: 'Total guests',
        statAvgMonth: 'Avg / month',
        statAvgPod: 'Avg / pod',
        statBusiestMonth: 'Busiest month',
        statBestMonth: 'Best month',
        statBiggestPod: 'Biggest pod',
        donutTotal: 'Total pods',
        legendValue: '{count} · {percent}%',
        aboutChart: 'About this chart',
        infoPods:
          'Each point is the number of your pods that take place in that month. Use the filter to change the months shown. Cancelled pods are not counted.',
        infoEarnings:
          'Host payouts approved for you in each of the last 12 months, counted in the month they were approved. Each bar is one month.',
        infoStatus:
          'How all your pods split by state, including cancelled ones. The centre shows the total and each row its count and share.',
        infoParticipants:
          'Guests who took a seat in each pod you hosted, oldest pod first. Your own spot is not counted.',
      },
    },
    hostManage: {
      yourHostingCategories: 'Your hosting categories',
      applyNow: 'Apply Now',
      create: 'Create',
      cancelPod: 'Cancel pod',
      commissionPct: '− Commission ({pct}%)',
      completeAPodToSeeYour: 'Complete a pod to see your share here.',
      completePod: 'Complete pod',
      continueDraft: 'Continue draft',
      couldNotCancelThePod: 'Could not cancel the pod',
      couldNotCompleteThePod: 'Could not complete the pod',
      couldNotReadThatTicket: 'Could not read that ticket',
      couldNotResubmitThePod: 'Could not resubmit the pod',
      createAPod: 'Create a Pod',
      customerPaid: 'Customer Paid',
      draftExpiresInHours: 'Deleted in {hours}h',
      draftStep: 'Step {step}/{total} · {title}',
      draftExpiresWithinHour: 'Deleted within the hour',
      draftPods: 'Draft pods',
      // A draft delete the server refused (already gone, not yours, offline); mWeb and the app.
      draftDeleteFailed: 'Could not delete the draft. Please try again.',
      draftRetentionNote:
        'Draft Pods are automatically deleted {days} days after they are created. Publish your Pod before it expires.',
      draftsExpiringSoon: 'Deleted in the next 24 hours',
      draftsExpiringSoonNote:
        'Publish these drafts now. The next cleanup removes them for good.',
      duncitRevenue: 'Duncit revenue',
      duncitTakenPct: 'Duncit Taken ({pct}%)',
      editPod: 'Edit pod',
      eventDate: 'Event date',
      filterCount: 'Filter ({count})',
      filterPods: 'Filter pods',
      gstPct: 'GST ({pct}%)',
      hostDashboardAndInsights: 'Host dashboard and insights',
      hostShare: 'Host Share',
      hostsManagement: 'Hosts Management',
      keepPod: 'Keep pod',
      markAttendance: 'Mark attendance',
      media: 'Media',
      noDraftsYet: 'No drafts yet. Pods you start saving will show up here.',
      noPodsMatchTheseFiltersTry: 'No pods match these filters. Try adjusting or resetting them.',
      noRequestedPods: 'No Requested Pods',
      noteForAttendees: 'Note for attendees',
      noteSharedWithAttendees: 'Note (shared with attendees)',
      otherDrafts: 'Other drafts',
      payout: 'Payout',
      podActions: 'Pod actions',
      podMedia: 'Pod Media',
      podsByMonth: 'Pods by month',
      pool: 'Pool',
      rejectedPods: 'Rejected Pods',
      rejectedPodsSubtitle:
        'The venue turned these slots down. Edit the pod and send the request again.',
      requestedOn: 'Requested on',
      requestedPods: 'Requested Pods',
      requestedPodsEmpty: 'Pods awaiting venue approval will appear here.',
      requestedPodsSubtitle: 'Waiting on the venue to approve the slot you asked for.',
      resubmitRequest: 'Resubmit request',
      saveChanges: 'Save changes',
      scanAttendeeEventTickets: 'Scan attendee event tickets',
      scanNext: 'Scan next',
      time: 'Time',
      type: 'Type',
      untitledPod: 'Untitled pod',
      venueBill: 'Venue bill',
      venuePrice: 'Venue price',
      venueReceives: 'Venue receives',
      viewProfile: 'View profile',
      yourAmount: 'Your Amount',
      yourAmount2: 'Your amount',
      yourCommission: 'Your Commission',
      yourCommissionPct: 'Your Commission ({pct}%)',
      youReceive: 'You receive',
    },
    hostsVenues: {
      hostsAndVenues: 'Hosts & Venues',
      joinMeeting: 'Join meeting',
    },
    interviewBooking: {
      emailIsRequired: 'Email is required',
      fullName: 'Full name',
      phoneCodeIsInvalid: 'Phone code is invalid',
      phoneMustContainOnlyDigits6: 'Phone must contain only digits (6-15 digits)',
      pickAtLeastOnePreferredTime: 'Pick at least one preferred time slot',
      venueAddress: 'Venue address',
      venueName: 'Venue name',
      yourNameIsRequired: 'Your name is required',
      zoneArea: 'Zone / Area',
      // The page validates as it is filled in rather than only on submit, so
      // every rule below needs a sentence of its own. The shapes come from
      // @duncit/regex, the same ones signup and Edit profile ask for.
      nameInvalid: 'Name can use letters, spaces, apostrophes and periods only',
      emailInvalid: 'Enter a valid email address',
      phoneIsRequired: 'Phone number is required',
      aboutRequired: 'Tell us a bit more (10+ characters)',
      aboutMax: 'This must be 2000 characters or fewer',
      venueNameMax: 'Venue name must be 120 characters or fewer',
      venueAddressMax: 'Venue address must be 500 characters or fewer',
      cityMax: 'City must be 80 characters or fewer',
      zoneMax: 'Zone must be 80 characters or fewer',
      slotsMax: 'Up to 5 time slots',
      typeInvalid: 'Select a valid type',
      slotStartInvalid: 'Start time must be a valid date',
      slotEndInvalid: 'End time must be a valid date',
      slotEndBeforeStart: 'End must be after start',
    },
    listProduct: {
      listYourProduct: 'List your product',
      sellYourProductsToTheDuncit: 'Sell your products to the Duncit community.',
    },
    location: {
      applyLocation: 'Apply location',
      searchAreaOrPinCode: 'Search area or PIN code',
      useMyLocation: 'Use my location',
    },
    mapEmbed: {
      openInMaps: 'Open in Maps',
      podLocationMap: 'Pod location map',
    },
    mediaCrop: {
      noCrop: 'No Crop',
      upload: 'Upload',
    },
    moments: {
      closePreview: 'Close preview',
      momentPreview: 'Moment preview',
      nextMoment: 'Next moment',
      previousMoment: 'Previous moment',
    },
    notFound: {
      goToHome: 'Go to home',
    },
    notifications: {
      allowNotifications: 'Allow notifications',
      noneYet: 'No notifications yet.',
    },
    // My Product Orders — the pod-shop order history. mWeb and the native app
    // render the same page (rule 27), so every key is used by BOTH surfaces.
    ordersHistory: {
      myProductOrders: 'My Product Orders',
      empty: 'No product orders yet',
      loadFailed: 'We could not load your orders.',
      retry: 'Try again',
      cancelled: 'This order was cancelled',
      cancelledOn: 'Cancelled on {date}',
      cancelReason: 'Reason: {reason}',
      deliveredOn: 'Delivered on {date}',
      // Where the money for a cancelled order stands.
      refundInitiated: 'Refund of {amount} initiated to your original payment',
      refundProcessedOn: 'Refund of {amount} processed on {date}',
      refundRecorded: 'Refund of {amount} recorded',
      refundFailed: 'Refund failed — our team will pay it out',
      coinsReturned: '{coins} coins returned to your wallet',
    },
    // One pod-shop order in full — mWeb /orders/:orderId and the app's
    // OrderDetail screen. Both surfaces render every key (rule 27); the
    // support* lines are the prefilled ticket (@duncit/utils orderSupportDraft).
    orderDetail: {
      title: 'Order details',
      orderNo: 'Order #{orderNo}',
      placedOn: 'Placed on {date}',
      total: 'Total {amount}',
      viewDetails: 'View details',
      openOrder: 'View details of order #{orderNo}',
      loadFailed: 'We could not load this order.',
      notFoundTitle: 'We could not find this order',
      notFoundBody: 'It may belong to another account, or the link may be out of date.',
      backToOrders: 'Back to my orders',
      tracking: 'Tracking',
      stepDone: 'Completed',
      stepCurrent: 'Current status',
      stepUpcoming: 'Upcoming',
      shipment: 'Shipment',
      notShippedYet: 'Courier details appear here once the seller books your shipment.',
      courier: 'Courier',
      awb: 'Tracking number (AWB)',
      copyAwb: 'Copy tracking number',
      awbCopied: 'Tracking number copied',
      copyFailed: 'Could not copy. Select the number and copy it by hand.',
      estimatedDelivery: 'Estimated delivery',
      courierStatus: 'Courier status',
      trackShipment: 'Track shipment',
      pickup: 'Pickup',
      pickupCode: 'Pickup code',
      pickupLocation: 'Pickup location',
      pickupHint: 'Show this code when you collect your order.',
      deliveryAddress: 'Delivery address',
      items: 'Items',
      qtyPrice: 'Qty {qty} × {price}',
      priceDetails: 'Price details',
      itemsTotal: 'Items total',
      deliveryCharge: 'Delivery charge',
      discount: 'Discount',
      coinsUsed: 'Coins used',
      totalPaid: 'Total paid',
      paymentMethod: 'Payment method',
      paymentPrepaid: 'Paid online',
      paymentCod: 'Cash on delivery',
      paymentRef: 'Payment reference',
      documents: 'Invoices',
      downloadInvoice: 'Download invoice',
      downloadSellerInvoice: 'Download seller invoice',
      sellerInvoicePending: 'The seller’s tax invoice becomes available once your order is booked with the courier.',
      downloadFailed: 'We could not download this document. Please try again.',
      noShareSheet: 'This device cannot save or share files.',
      needHelp: 'Need help?',
      getHelp: 'Get help with this order',
      supportSubject: 'Help with order #{orderNo}',
      supportIntro: 'I need help with this order.',
      supportOrder: 'Order: #{orderNo}',
      supportItems: 'Items: {items}',
      supportStatus: 'Status: {status}',
      supportAwb: 'AWB: {awb}',
      supportPaymentRef: 'Payment reference: {ref}',
    },
    // "Report a problem" on one item of a pod-shop order — mWeb's order page
    // dialog and the app's sheet. Both surfaces render every key.
    itemIssue: {
      report: 'Report a problem',
      reportItem: 'Report a problem with {name}',
      viewTicket: 'View ticket {ticketNo}',
      title: 'Report a problem',
      itemLine: '{name} · Order #{orderNo}',
      typeLabel: 'What is wrong?',
      typeDamaged: 'Arrived damaged or broken',
      typeDefective: 'Faulty or does not work',
      typeWrongItem: 'Wrong item received',
      typeMissingParts: 'Parts are missing',
      typeOther: 'Something else',
      descriptionLabel: 'Describe the problem',
      descriptionHint: 'Say what is wrong and when you noticed it, in {min} to {max} characters.',
      photosCaption: 'Photos ({count}/{max})',
      photosHint: 'Add at least one clear photo that shows the problem and the whole item.',
      addPhoto: 'Add photo',
      imageOnly: 'Choose an image file.',
      keepWarning: 'Keep the item and its packaging until support has replied.',
      notReturn: 'This opens a support ticket. It does not start a return or a refund.',
      errorPickType: 'Pick what is wrong',
      errorDescriptionShort: 'Please write at least {min} characters',
      errorDescriptionLong: 'Please keep it under {max} characters',
      errorPhotoRequired: 'Add at least one photo',
      errorTooManyPhotos: 'Add at most {max} photos',
      submit: 'Send to support',
      submitting: 'Sending…',
      submitFailed: 'We could not send your report. Please try again.',
      sent: 'Sent to support. You can follow the replies on your ticket.',
      loadFailed: 'We could not check your earlier reports for this order.',
    },
    // Pod Shop orders put back together by checkout — My Orders and one order's
    // page. Both surfaces render every key (@duncit/utils pod-shop-orders).
    podShopOrders: {
      myOrders: 'My Orders',
      checkoutTitle: 'Payment for this checkout',
      amountPaid: 'Amount paid',
      paidOn: 'Paid on',
      methodRazorpay: 'Online (Razorpay)',
      methodCoins: 'Duncit Coins',
      methodCoupon: 'Coupon',
      methodCash: 'Cash',
      methodTest: 'Test payment',
      razorpayId: 'Razorpay payment ID',
      couponDiscount: 'Coupon discount',
      includesPodBooking: 'This payment also covered your pod booking.',
      paymentRefunded: 'This payment was refunded.',
      refunds: 'Refunds',
      returnNo: 'Return {returnNo}',
      paymentLoading: 'Loading payment details',
      paymentLoadFailed: 'We could not load the payment details.',
      invoice: 'Download invoice',
      partOf: 'Order {index} of {count} in this checkout',
      alsoInCheckout: 'Also in this checkout',
      soldBy: 'Sold by {brand}',
      soldByDuncit: 'Sold by Duncit',
      courierEstimate: 'Courier estimate: {date}',
      orderTotal: 'Order total',
    },
    // Pod-shop returns — asked for from a delivered order on My Product Orders.
    // Both surfaces render every key.
    podShopReturns: {
      returnItems: 'Return items',
      returnBy: 'Return by {date}',
      dialogSubtitle: 'Order #{orderNo} — pick what you are sending back.',
      itemsLabel: 'Items to return',
      qtyOf: '{qty} of {max}',
      decreaseQty: 'Return one fewer {name}',
      increaseQty: 'Return one more {name}',
      reasonLabel: 'Why are you returning it?',
      reasonDamaged: 'Arrived damaged or defective',
      reasonWrongItem: 'Received the wrong item',
      reasonNotAsDescribed: 'Not as described',
      reasonSizeFit: 'Size or fit is not right',
      reasonNoLongerNeeded: 'No longer needed',
      reasonOther: 'Something else',
      commentsLabel: 'Anything else we should know? (optional)',
      errorPickItem: 'Pick at least one item to return',
      errorQtyTooHigh: 'That is more than you can still return',
      errorPickReason: 'Pick a reason',
      errorCommentsTooLong: 'Please keep it under 2000 characters',
      submit: 'Request return',
      submitting: 'Sending…',
      submitFailed: 'We could not send your return request. Please try again.',
      requested: 'Return requested. We will let you know once the brand reviews it.',
      sectionTitle: 'Returns',
      returnNo: 'Return #{returnNo}',
      statusRequested: 'Requested',
      statusApproved: 'Approved',
      statusRejected: 'Rejected',
      statusPickupScheduled: 'Pickup scheduled',
      statusReceived: 'Received',
      statusRefunded: 'Refunded',
      statusCancelled: 'Cancelled',
      pickupAwb: 'Pickup AWB {awb}',
      decisionNote: 'Note: {note}',
      cancelReturn: 'Cancel return',
      cancelConfirmTitle: 'Cancel this return?',
      cancelConfirmMessage:
        'Return #{returnNo} will be withdrawn. You can ask again while the return window is open.',
      keepReturn: 'Keep return',
      cancelled: 'Return cancelled',
      cancelFailed: 'We could not cancel this return. Please try again.',
      loadFailed: 'We could not load your returns.',
    },
    paymentLottie: {
      paymentSuccessful: 'Payment successful',
      processingPayment: 'Processing payment',
    },
    podIdeas: {
      commentOnIdea: 'Comment on idea',
      couldNotSubmitYourIdeaPlease: 'Could not submit your idea. Please try again.',
      deleted: 'Deleted',
      deleteIdea: 'Delete idea',
      deleteThisIdea: 'Delete this idea?',
      ideaNotFound: 'Idea not found.',
      ideaSubmittedItWillAppearPublicly: 'Idea submitted! It will appear publicly once approved.',
      likeIdea: 'Like idea',
      linkCopiedToClipboard: 'Link copied to clipboard',
      noIdeasYetBeTheFirst: 'No ideas yet — be the first to share one!',
      pleaseSelectASuperCategoryCategory: 'Please select a Super Category, Category and Sub Category.',
      pleaseSignInToShareAn: 'Please sign in to share an idea',
      podIdeas: 'Pod Ideas',
      rejected: 'Rejected',
      searchIdeas: 'Search ideas…',
      searchPodIdeas: 'Search pod ideas',
      shareAnIdea: 'Share an idea',
      shareAPodIdea: 'Share a pod idea',
      shareIdea: 'Share idea',
      submitIdea: 'Submit idea',
      thisPermanentlyRemovesTheIdeaIts: 'This permanently removes the idea, its likes, and all comments.',
      thisWillPermanentlyRemoveTheIdea: 'This will permanently remove the idea, its likes, and all comments.',
      titleAndDescriptionAreBothRequired: 'Title and description are both required.',
      describeTheVibeFormatLocationAudience: 'Describe the vibe, format, location, audience…',
    },
    podPlans: {
      browsePlansAndPickWhatFits: 'Browse plans and pick what fits your vibe.',
      podPlans: 'Pod Plans',
    },
    podPlansPage: {
      comingSoon: 'Coming soon',
    },
    policy: {
      downloadPdf: 'Download PDF',
    },
    policyPage: {
      noPolicySpecified: 'No policy specified.',
    },
    policyPdfButton: {
      couldNotPrepareThePdfPlease: 'Could not prepare the PDF. Please try again.',
    },
    productDetailPage: {
      productNotFound: 'Product not found.',
      loadError: 'Could not load this product. Please try again.',
      noDescription: 'No description provided.',
      // Told before buying: how long it is good for and whether it can come back.
      bestBefore: 'Best before',
      returns: 'Returns',
      returnWithinOneDay: 'Within 1 day of delivery',
      returnWithinDays: 'Within {days} days of delivery',
      notReturnable: 'Not returnable',
      // Struck through beside the price: this item's own MRP.
      mrp: 'MRP {amount}',
      noPod:
        "Products are purchased from a pod's shop while booking — find this product in a pod near you.",
      podsError: 'Could not check which pods stock this product.',
      retry: 'Try again',
      // The product page's rows and bottom bar (mWeb + native).
      delivery: 'Delivery',
      deliveryTo: 'Delivery {price} to {pincode}',
      deliveryFreeTo: 'Free delivery to {pincode}',
      deliveryAtCheckout: 'The charge shows at checkout',
      sameAtCheckout: 'Same amount at checkout',
      returnDays: '{days} day return',
      noReturn: 'No returns',
      readPolicy: 'Read the return policy',
      soldBy: 'Sold by {brand}',
      marketplace: 'Duncit runs the marketplace',
      aboutBrand: 'About {brand}',
      byBrand: 'by {brand}',
      changeAddress: 'Change delivery address',
      addToCart: 'Add to cart · {price}',
      goToCart: 'Go to cart',
      share: 'Share',
      quantity: 'Quantity',
      quantityLess: 'One less',
      quantityMore: 'One more',
    },
    // What a Pod Shop buyer is told before paying (mWeb + native).
    podShopTerms: {
      returnWithinOneDay: 'Returnable within 1 day of delivery',
      returnWithinDays: 'Returnable within {days} days of delivery',
      notReturnable: 'Not returnable',
      deliveryFee: 'Delivery {price} per parcel',
      freeFrom: 'Free delivery from {price}',
      freeDelivery: 'Free delivery',
      atCheckout: 'Delivery charge shows at checkout',
      collect: 'No delivery fee, collected at the pod',
      sellerTitle: 'Seller details',
      seller: 'Seller',
      address: 'Address',
      gstin: 'GSTIN',
      customerCare: 'Customer care',
      email: 'Email',
      website: 'Website',
      countryOfOrigin: 'Country of origin',
      importer: 'Imported by',
      warranty: 'Warranty or guarantee',
      returnShipping: 'Return shipping cost',
      grievanceOfficer: 'Grievance Officer',
    },
    productsManage: {
      avgPrice: 'Avg price',
      ecommStudio: 'ecomm Studio',
      inStock: 'In stock',
      noProductsInCatalogue: 'No products in the catalogue yet.',
      productFeaturesAreNotAvailableRight: 'Product features are not available right now.',
      products: 'Products',
      stockByProduct: 'Stock by product',
    },
    commPreference: {
      title: 'Communication Preferences',
      // The line under the single row in Profile Settings, and the line under
      // the hub's own heading. Two places, two sentences: the row says what is
      // behind it, the hub says what the reader is about to choose.
      entryHint: 'Email, WhatsApp and SMS',
      blurb: 'Pick a channel to choose what Duncit sends you there.',
      // Channel names. Rendered by the section AND by each channel's own
      // screen, so they are named once.
      email: 'Email',
      whatsapp: 'WhatsApp',
      sms: 'SMS',
      emailHint: 'Choose which emails we send you',
      whatsappHint: 'Choose which WhatsApp messages we send you',
      smsHint: 'Choose which text messages we send you',
      // "Authentication messages", not "one-time codes": the reader is being
      // asked where a security message may reach them, and half of them have
      // never called the six digits inside it a code.
      authTitle: 'Authentication messages',
      authBody:
        'The messages that prove it is you — signing in, and marking attendance at a pod.',
      authSentTo: 'Sent to {destination}.',
      // The switch is disabled rather than allowed to strand somebody — the
      // same shape as Connected Accounts' only-way-in guard.
      authLocked:
        'This is the only channel that can reach you, so authentication messages stay on here.',
      // The hub's one-line summary per channel.
      authOn: 'Authentication messages on',
      authOff: 'Authentication messages off',
      emailMissing: 'Add an email address to get messages here.',
      whatsappMissing: 'Add a WhatsApp number to get messages here.',
      smsMissing: 'Add a phone number to get messages here.',
      saved: 'Preferences updated',
      saveFailed: 'Could not change that. Please try again.',
      loadFailed: 'Could not load your communication preferences.',
    },
    // Changing the email address, phone number or WhatsApp number on the
    // account. Rendered by mWeb and the native app from ONE label builder in
    // @duncit/utils, so the two screens cannot say different things (rule 27).
    contactChange: {
      // The contact-change form refuses input the same way on mWeb and native —
      // the rules live in @duncit/forms/schemas, so these sentences are shared
      // rather than hard-coded once per surface (rule 38).
      validation: {
        emailTooLong: 'That address is too long',
        emailInvalid: 'Enter a valid email address',
        extensionInvalid: 'Pick a country code',
        phoneInvalid: 'Enter a valid phone number',
        otpInvalid: 'Enter the 6-digit code',
      },
      emailName: 'Email',
      emailField: 'New email address',
      emailEmpty: 'No email address yet',
      emailTitle: 'Change email address',
      emailHint: 'We will email a 6-digit code to the new address to confirm it is yours.',
      phoneName: 'Phone number',
      phoneField: 'New phone number',
      phoneEmpty: 'No phone number yet',
      phoneTitle: 'Change phone number',
      // For a screen that needs a number the account does not hold.
      addPhone: 'Add a phone number',
      phoneDirectHint:
        'This is the number Duncit will reach you on. It is saved as soon as you enter it.',
      // While the phone_otp_verification flag is on, the number is proved first.
      phoneCodeHint: 'We will text a 6-digit code to this number to confirm it is yours.',
      // Under a number box typed back to the number the account already has.
      phoneCurrent: 'This is your current phone number, enter a different number to make a change.',
      whatsappName: 'WhatsApp number',
      whatsappEnterField: 'Enter WhatsApp number',
      whatsappCurrent:
        'Please enter a different WhatsApp Number to request a change. The entered number is same as the current WhatsApp Number',
      whatsappEmpty: 'No WhatsApp number yet',
      whatsappTitle: 'Change WhatsApp number',
      whatsappHint: 'We will send a 6-digit code on WhatsApp to confirm the new number is yours.',
      change: 'Change',
      add: 'Add',
      sendCode: 'Send code',
      sending: 'Sending…',
      // The contact number is stored straight, so its button says what it does.
      saveNumber: 'Save number',
      savingNumber: 'Saving…',
      codeLabel: '6-digit code',
      codeSentTo: 'We sent a code to {destination}.',
      verifyAndSave: 'Verify and save',
      verifying: 'Verifying…',
      resend: 'Send another code',
      editValue: 'Change this',
      cancel: 'Cancel',
      unchanged: 'That is what your account already has.',
      // The new number is checked as it is typed; a number another account
      // already holds keeps Send code / Save number shut.
      checkingNumber: 'Checking availability…',
      numberTaken: 'This number already exists on another account. Use a different number.',
      // Shown only while no SMS or WhatsApp transport is wired, which is when
      // the server hands the code back rather than sending it anywhere.
      testCode: 'Test code: {code}',
      whyOtp:
        'We ask for a code so nobody else can move your account to an address or number you do not use.',
      // All three are required, so Edit profile says so once under the rows
      // rather than three times beside them.
      allRequired:
        'Your email address, phone number and WhatsApp number are all required.',
      // Beside a phone or WhatsApp number a one-time code has proved.
      verified: 'Verified',
      saved: '{channelName} updated',
    },
    // The interests survey after sign-up. It can always be left for later.
    interests: { skip: 'Skip for now' },
    smsPreference: {
      title: 'SMS Preference',
      subtitle: 'These are the texts we send to {destination}.',
      noNumber: 'Add a phone number to your account to receive texts.',
      // Said plainly rather than implied by an empty list: a screen with one
      // switch on it reads as broken unless it says why.
      authOnly:
        'Authentication messages are the only texts Duncit sends today. There are no marketing or reminder texts to switch off.',
      loadFailed: 'Could not load your SMS preferences.',
    },
    profile: {
      noPodsYet: 'No pods yet.',
      aboutYourPet: 'About your pet',
      accountSettings: 'Account settings',
      addPost: 'Add post',
      addYourFirstPost: 'Add your first post',
      ageYrs: 'Age (yrs)',
      badges: 'Badges',
      breedOrTypeYourOwn: 'Breed (or type your own)',
      deletePost: 'Delete post',
      deleteThisPost: 'Delete this post?',
      dogCat: 'Dog, Cat, …',
      hostApplication: 'Host application',
      label: 'Label',
      likePost: 'Like post',
      links: 'Links',
      petName: 'Pet name',
      petProfile: 'Pet profile',
      petProfile2: 'Pet Profile',
      pickAnImageToShare: 'Pick an image to share.',
      postNotFound: 'Post not found.',
      profileDescription: 'Profile description',
      profileSettings: 'Profile settings',
      removeLink: 'remove link',
      savePhoto: 'Save photo',
      sharePhotos: 'Share Photos',
      sharePost: 'Share post',
      shareYourFirstPhoto: 'Share your first photo',
      species: 'Species',
      thisWillPermanentlyRemoveThePost: 'This will permanently remove the post and all its comments.',
      userHost: 'User Host',
      userVenues: 'User Venues',
      verifyEmail: 'Verify email',
      // An account with no email address (it signed up with a number) adds one here.
      addEmail: 'Add an email address',
      addEmailHint: 'Add your email to get receipts and updates there too.',
      otpVerifiedTitle: 'OTP verified',
      otpVerifiedBody: '{email} is now verified on your Duncit account.',
      otpVerifiedBodyNoEmail: 'Your email is now verified on your Duncit account.',
      otpVerifiedAnimation: 'Email verified',
      whenYouSharePhotosTheyWill: 'When you share photos, they will appear on your profile.',
      writeACaption: 'Write a caption…',
      yourProfile: 'Your Profile',
      chooseImageForYourPost: 'Choose image for your post',
      createANewPodIdea: 'Create a new pod idea',
      editMyProfile: 'Edit my profile',
      openAccountSettings: 'Open account settings',
      uploadPetPhoto: 'Upload pet photo',
      profileSections: 'Profile sections',
      screenTitle: 'Profile',
      loadError: 'Could not load your profile.',
      shortcutHosting: 'Hosting',
      shortcutVenue: 'Venue',
      shortcutPet: 'Pet',
      upcomingCount: 'Upcoming {count}',
      pastCount: 'Past {count}',
      pastPods: 'Past',
      noUpcomingPods: 'No upcoming pods.',
      noPastPods: 'No past pods yet.',
      seatsOf: '{taken} of {total} seats',
      seatsJoined: '{count} joined',
      podHostedBy: 'Hosted by {names}',
      tabPosts: 'Posts',
      tabTheirPods: 'Their Pods',
      tabMyPods: 'My Pods',
      noJoinedPods: 'No pods joined yet.',
      noHostedPods: 'No pods hosted yet.',
      podsLoadFailed: 'Pods could not be loaded.',
    },
    profileAvatar: {
      changeProfilePhoto: 'Change profile photo',
      viewYourStory: 'View your story',
      closePhoto: 'Close photo',
      profilePhoto: 'Profile photo',
      rotation: 'Rotation',
      zoom: 'Zoom',
    },
    publicProfile: {
      editMyProfile: 'Edit my profile',
      profile: 'Profile',
      userNotFound: 'User not found.',
    },
    contacts: {
      sidebarLabel: 'Your Contacts on Duncit',
      sidebarCaption: 'See who from your phone is here',
      title: 'Your Contacts on Duncit',
      subtitle: 'Find the people you already know, follow them and join their pods.',
      allowTitle: 'Allow contact access',
      allowBody:
        'Duncit reads the phone numbers in your contacts to find friends who already have an account. Only the matches are kept — never your phone book.',
      allowButton: 'Allow contacts',
      resync: 'Refresh contacts',
      syncing: 'Finding your contacts…',
      // A big phone book goes up in slices and both lists stream in page by
      // page, so the screen says how far along it is instead of freezing.
      syncProgress: 'Syncing {sent} of {total} contacts…',
      loadProgress: 'Loading your contacts — {loaded} of {total}',
      loadMoreFailed: 'Some of your contacts could not be loaded.',
      loadRetry: 'Try again',
      lastSynced: 'Last synced {when}',
      matched: {
        one: '{count} contact is on Duncit',
        other: '{count} contacts are on Duncit',
      },
      noneMatched: 'None of your contacts are on Duncit yet. Invite them and check back.',
      notSyncedYet: 'Allow contact access to see who from your phone is already here.',
      pickerUnavailable:
        'This browser cannot read contacts. Open the Duncit app to sync them — matches synced from the app show here too.',
      permissionDenied: 'Contact access was not allowed. You can enable it from your phone settings.',
      permissionBlocked:
        'Contact access is turned off for Duncit. Open Settings, allow Contacts, then come back and tap Allow contacts.',
      openSettings: 'Open Settings',
      syncFailed: 'Your contacts could not be synced. Please try again.',
      filterAll: 'All',
      filterNearby: 'Nearby',
      searchPlaceholder: 'Search by name or @handle',
      radarLabel: 'Radar of your contacts on Duncit',
      you: 'You',
      nearbyBadge: 'Nearby',
      noMatchesForSearch: 'No contacts match your search.',
      noneNearby: 'None of your contacts are in your city yet.',
      savedAs: 'Saved as {label}',
      // The third tab: the phone-book numbers that reached nobody, and the
      // two ways to ask them — one row, or the ticked ones.
      filterInvite: 'Invite',
      toInvite: {
        one: '{count} contact is not on Duncit yet.',
        other: '{count} contacts are not on Duncit yet.',
      },
      inviteBody:
        'These contacts are not on Duncit yet. Invite them on WhatsApp — when they join with your link you both earn Duncit Coins.',
      notOnDuncitYet: 'Not on Duncit yet',
      invite: 'Invite',
      invited: 'Invited',
      selectFor: 'Select {name}',
      inviteSelected: 'Invite selected ({count})',
      invitesSent: {
        one: '{count} invite sent on WhatsApp.',
        other: '{count} invites sent on WhatsApp.',
      },
      invitesSkipped: 'Nobody was invited — they have all been invited already, or invites are switched off.',
      invitesFailed: 'Those invites could not be sent. Please try again.',
      everyoneIsHere: 'Everyone in your contacts is already on Duncit.',
      clear: 'Remove synced contacts',
      clearConfirmTitle: 'Remove synced contacts?',
      clearConfirmBody:
        'Duncit will forget which of your contacts are here. You can allow access again any time.',
      cleared: 'Synced contacts removed.',
    },
    registerVenue: {
      beAVenueOwner: 'Be a Venue Owner',
      listYourVenueAndHostPods: 'List your venue and host pods at your space.',
    },
    saved: {
      noSavedPodsYetTapThe: 'No saved pods yet. Tap the bookmark on a pod to save it.',
      savedItems: 'Saved Items',
      searchSavedPods: 'Search saved pods',
      removeFromSaved: 'Remove {title} from saved',
      unsaveFailed: "Couldn't remove this pod. Please try again.",
      subCategory: 'Sub Category',
      superCategory: 'Super Category',
    },
    savedItems: {
      filterByCategory: 'Filter by category',
      sortSavedPods: 'Sort saved pods',
      subCategory: 'Sub category',
    },
    search: {
      browseTheFullSetOfCategories: 'Browse the full set of categories and discover communities that match what you love.',
      closeFilter: 'Close filter',
      closeSort: 'Close sort',
      chooseSuperFirst: 'Select a super category first',
      chooseCategoryFirst: 'Select a category first',
      exploreExperiencesHappeningSoon: '🔥 Explore Experiences Happening Soon',
      exploreOtherInterests: 'Explore Other Interests',
      filterByCategory: 'Filter by Category',
      moreClubsWorthExploring: '✨ More Clubs Worth Exploring',
      searchClubsPodsCategoriesOrActivities: 'Search clubs, pods, categories or activities…',
      sortResults: 'Sort Results',
      turnYourPassionIntoSomethingBigger: 'Turn Your Passion Into Something Bigger',
    },
    sidebar: {
      completeYourProfile: 'Complete your profile',
      refreshing: 'Refreshing your menu',
      // Captions for the two tiles that came down from the bottom bar. Every
      // other tile in that grid says what it is for, so these do too.
      chatsCaption: 'Your pod conversations',
      followingCaption: 'People and clubs you follow',
      // The completion nudge inside the profile card.
      profileProgress: 'Your profile is {pct}% complete',
      complete: 'Complete',
      // Quick Access: the six tiles a member picks (catalogue in @duncit/utils profile-menu).
      quickAccess: 'Quick Access',
      edit: 'Edit',
      editQuickAccess: 'Edit Quick Access',
      editorHint: 'Pick {max} shortcuts and put them in the order you like.',
      editorCount: '{selected} of {max} picked',
      editorMoveUp: 'Move {label} up',
      editorMoveDown: 'Move {label} down',
      editorSave: 'Save',
      editorReset: 'Reset to default',
      editorInvalid: 'Pick exactly {max} shortcuts to save.',
      editorSaveFailed: 'Your shortcuts are set for now, but this device could not keep them for next time.',
      unreadBadge: '{unread} unread',
      // Menu destinations without a page title of their own to borrow.
      earnWithDuncit: 'Earn with Duncit',
      helpSupport: 'Help & Support',
      help: 'Help',
      faqs: 'FAQs',
      tutorials: 'Learnings',
      productOrders: 'My Product Order History',
      // The Account section subtitle's short name for the contacts row.
      contacts: 'Contacts',
      // The collapsible section cards.
      sectionExplore: 'Explore & Community',
      sectionWork: 'Work & Earnings',
      sectionLoyalty: 'Loyalty',
      // The closed Loyalty card cycles through these.
      loyaltyRefer: 'Refer a friend, get {coins} Duncit Coins',
      loyaltyFriend: 'Your friend gets {coins} coins too',
      loyaltyGift: 'Gift cards from {amount}',
      sectionShopping: 'Shopping & Orders',
      sectionAccount: 'Account & Preferences',
      sectionSupport: 'Support & Legal',
      appVersion: 'App version {version}',
    },
    sos: {
      sendSos: 'Send SOS',
    },
    status: {
      muteVideo: 'Mute video',
      noOneHasViewedThisStory: 'No one has viewed this story yet.',
      openDetails: 'Open details',
      unmuteVideo: 'Unmute video',
      // The Duncit tile: statuses the team publishes from Marketing > Status.
      officialName: 'Duncit',
      officialTile: 'Duncit status',
      officialOpenLink: 'See more',
    },
    statusUpload: {
      preparingStatusUpload: 'Preparing status upload...',
      savingStatus: 'Saving status...',
      statusUploaded: 'Status uploaded.',
      trimStart: 'Trim start',
    },
    support: {
      // Shown when a Support option is switched off in Tech > Feature Flags.
      featureOff: 'This option is switched off for now. Please use another way to reach us from Support.',
      addFiles: 'Add files',
      attachFilesCount: 'Attach files ({count}/{max})',
      uploadingFiles: 'Uploading…',
      aShortSummary: 'A short summary',
      closeFaq: 'Close FAQ',
      couldNotSubmitPleaseTryAgain: 'Could not submit. Please try again.',
      dismiss: 'Dismiss',
      name: 'Name',
      pickACategory: 'Pick a category.',
      reOpenTicket: 'Re-open ticket',
      searchHelpTopics: 'Search help topics',
      subjectAndMessageAreRequired: 'Subject and message are required.',
      support: 'Support',
    },
    supportChat: {
      anythingToAddOptional: 'Anything to add? (optional)',
      attachDocument: 'Attach document',
      attachFile: 'Attach file',
      chatOptions: 'Chat options',
      couldNotReOpenThisChat: 'Could not re-open this chat.',
      emailThisChat: 'Email this chat',
      howDidWeDo: 'How did we do?',
      reasonForReOpeningOptional: 'Reason for re-opening (optional)',
      reOpenThisConversation: 'Re-open this conversation',
      retrySending: 'Retry sending',
      skip: 'Skip',
      typeAMessage: 'Type a message…',
    },
    supportHub: {
      // Section titles on the support hub.
      frequentlyAsked: 'Frequently Asked',
      moreWaysToReachUs: 'More ways to reach us',
      topics: 'Topics',
      callUsOrGetACallback: 'Call us or get a callback',
      describeTheIssue: 'Describe the issue',
      eGMedicalHelpNeeded: 'e.g. medical help needed',
      emergencyHelpAtYourLivePod: 'Emergency help at your live pod',
      everyRequestYouHaveRaisedIn: 'Every request you have raised, in one list',
      haveABurningQuestion: 'Have a burning question?',
      newTicket: 'New Ticket',
      raiseAnIssueWithOurTeam: 'Raise an issue with our team',
      realTimeChatWithOurSupport: 'Real-time chat with our support team',
      searchOurHelpCenterOrTalk: 'Search our help center or talk to us',
      sendFeedbackOrReportAnIssue: 'Send feedback or report an issue — it reaches our team instantly',
      sosSentHangTight: 'SOS sent. Hang tight.',
      thanksYourFeedbackHasBeenSent: 'Thanks! Your feedback has been sent to our team.',
      youHaveNotRaisedAnySupport: 'You have not raised any support requests yet.',
    },
    supportTickets: {
      couldNotEmailTheTranscript: 'Could not email the transcript.',
      couldNotReOpenThisTicket: 'Could not re-open this ticket.',
      emailThisTicket: 'Email this ticket',
      readFaqs: 'Read FAQs',
      ticketOptions: 'Ticket options',
    },
    surveyGate: {
      aFewQuickQuestionsBeforeYou: 'A few quick questions before you continue.',
      anythingWeShouldKnowOptional: 'Anything we should know? (optional)',
      bookYourOnboardingMeeting: 'Book your onboarding meeting',
      change: 'Change',
      couldNotBookTheSlotPlease: 'Could not book the slot — please try again.',
      fromYourProfile: 'From your profile.',
      noSlotsAreOpenRightNow: 'No slots are open right now — please check back soon.',
      pickASlotThatWorksFor: 'Pick a slot that works for you.',
      weLookForwardToMeetingYou: 'We look forward to meeting you.',
      yourAnswers: 'Your answers',
      youReBooked: 'You’re booked!',
    },
    surveyOnboarding: {
      phoneRequiredNotice:
        'Phone number is required so our team can reach you. Please add your Phone number from Profile to proceed.',
      fieldRequired: 'This field is required.',
      backToHome: 'Back to Home',
      changeCategory: 'Change category',
      countryCode: 'Country code',
      goToProfile: 'Go To Profile',
      notes: 'Notes',
      okay: 'Okay',
    },
    // Duncit's links on the Host / Venue / Club Admin survey pages (mWeb
    // SurveyGatePage, native OnboardingSurvey), set in Onboarding > Onboarding Intro.
    socialHandles: {
      title: 'Social Media Handles',
      x: 'X',
      instagram: 'Instagram',
      youtube: 'YouTube',
      facebook: 'Facebook',
      website: 'Duncit Website',
      opensInNewTab: '{name}, opens in a new tab',
    },
    ticketDetails: {
      markResolved: 'Mark resolved',
      sendReply: 'Send reply',
      ticketDetails: 'Ticket Details',
      notFound: 'This ticket could not be found.',
    },
    tourGuide: {
      back: 'Back',
      completed: 'Completed',
      intro: 'Take a guided walkthrough of any screen, as often as you like.',
      restart: 'Restart',
      restartAria: 'Restart the {name} tour',
      start: 'Start',
      startAria: 'Start the {name} tour',
      tourGuide: 'Tour Guide',
    },
    // Every guided walkthrough. @duncit/tours holds the structure (anchors,
    // routes, roles) and points at these keys; the copy lives here so both
    // overlays — mWeb's Joyride and the native tour guide — read one wording.
    tours: {
      booking: {
        backout: {
          body: 'You can back out of a pod you have joined. If you paid for it, your refund is released once someone takes the spot.',
          title: 'Changed your mind?',
        },
        caption: 'From holding a spot to holding a ticket — open any booking to start',
        summary: {
          body: 'The pod you booked, when it runs and what the spot cost you.',
          title: 'Your booking',
        },
        ticket: {
          body: 'Download your ticket here. The QR code inside it is what gets scanned at the door.',
          title: 'Your ticket',
        },
        title: 'Booking Flow',
      },
      club: {
        caption: 'Following a club and finding its pods — open any club to start',
        follow: {
          body: 'Following puts this club’s new pods in front of you as they are published.',
          title: 'Follow',
        },
        header: {
          body: 'Who runs it and what it is about, in the club’s own words.',
          title: 'The club',
        },
        pods: {
          body: 'Everything this club has coming up. Tap any pod to book.',
          title: 'Its pods',
        },
        title: 'Club Page',
      },
      close: 'Close',
      createPod: {
        caption: 'Hosting your own pod, step by step',
        club: {
          body: 'Pick your category, then a locality in your city. Its clubs open below with a count, so choose the one this pod belongs to.',
          title: 'Start with your club',
        },
        publish: {
          body: 'This carries you through to the last step, where you set a ticket price and see what you take home after fees. Nothing is published until you press Create Pod.',
          title: 'Pricing, then publish',
        },
        steps: {
          journey: {
            body: 'Where it happens and its club, then the basics, then a venue slot — the slot you pick sets your pod’s date and time. What you type is saved as a draft as you go.',
          },
          title: 'Four steps',
        },
        title: 'Create Pod',
      },
      finish: 'Finish',
      finishTour: 'Finish tour',
      home: {
        caption: 'Pods, clubs, search and everything on your home screen',
        categories: {
          body: 'Browse by interest — sports, music, food and the rest. Picking one narrows everything below.',
          title: 'Categories',
        },
        clubs: {
          body: 'Clubs are the communities that run pods. Follow a club to keep seeing what it puts on.',
          title: 'What are Clubs?',
        },
        filters: {
          body: 'Narrow the list by date, price and distance to find something that actually fits your week.',
          title: 'Filters',
        },
        notifications: {
          body: 'Booking confirmations, reminders and club updates land here.',
          title: 'Notifications',
        },
        pods: {
          body: 'Pods are the meetups you can join — a game, a class, a jam. Tap one to see the details and book a spot.',
          title: 'What are Pods?',
        },
        profile: {
          body: 'Your bookings, saved pods, account settings and the ways to earn with Duncit all live behind this.',
          title: 'Your profile',
        },
        search: {
          body: 'Look for a pod, a club or a place by name whenever you know what you are after.',
          title: 'Search',
        },
        title: 'Home',
      },
      next: 'Next',
      nextStep: 'Next step',
      podDetails: {
        book: {
          body: 'Reserve a place here. You will get a ticket by email with a link straight back to this pod.',
          title: 'Book your spot',
        },
        caption: 'Reading a pod and booking a spot — open any pod to start',
        spots: {
          body: 'How many places are still open. Popular pods fill up, so this moves.',
          title: 'Spots left',
        },
        summary: {
          body: 'When it runs, where it is and what a spot costs.',
          title: 'The essentials',
        },
        title: 'Pod Details',
      },
      previous: 'Previous',
      previousStep: 'Previous step',
      profile: {
        caption: 'Your account, bookings and ways to earn',
        details: {
          body: 'Your name and photo. Tap through for the profile other people see, and to keep your details current.',
          title: 'Your profile',
        },
        earn: {
          body: 'Host a pod, register a venue, list a product or run a club.',
          title: 'Earn with Duncit',
        },
        history: {
          body: 'Everything you have booked, past and upcoming, with your tickets.',
          title: 'Pod history',
        },
        title: 'Profile',
      },
      skip: 'Skip',
      skipTour: 'Skip tour',
    },
    venueDetailsPage: {
      copyLink: 'Copy link',
      venueNotFound: 'Venue not found',
      venueUnavailable: 'This venue link may be unavailable or the venue may not be approved yet.',
      linkCopied: 'Venue link copied',
      copyUnavailable: 'Copy is unavailable in this browser',
      map: 'Map',
      directions: 'Directions',
      upTo: 'Up to {capacity} people',
      podsComing: {
        one: '{count} pod coming up',
        other: '{count} pods coming up',
      },
      fullMenu: 'Full menu',
      orderFood: 'Order food',
      offers: 'What this place offers',
      showAll: 'Show all {count}',
      showLess: 'Show less',
      seeAllPhotos: 'See all {count}',
      hostingTitle: 'Hosting here?',
      hostingHint: 'See venue fees and minimum guests',
    },
    venueEarnings: {
      earnings: 'Earnings',
      lifetime: 'Lifetime',
      payoutsAppearHereAfterAPod: 'Payouts appear here after a pod at your venue completes.',
      showPayoutBreakdown: 'Show payout breakdown',
    },
    // A venue's food menu and its scan-the-QR order. The status, payment, diet,
    // spice and error keys are addressed from @duncit/utils (venue-food).
    venueFood: {
      tabsLabel: 'Venue sections',
      tabMenu: 'Menu',
      tabEvents: 'Events',
      menuTitle: 'Menu',
      menuEmpty: 'This venue has not added its menu yet.',
      vegOnly: 'Veg only',
      discountBanner: '{pct}% off on QR orders',
      unavailable: 'Unavailable',
      removeItem: 'Remove {name} from your cart',
      viewImage: 'View the photo of {name}',
      maxLines: 'One order can hold at most {max} different dishes.',
      trackOrder: 'Track your order {orderNo}',
      // The guest's call from a table's own QR sticker (Venue Smart).
      callStaff: {
        atTable: 'You are at table {table}',
        action: 'Call a staff member',
        sent: 'A staff member is on the way.',
        already: 'Staff already know. Someone will be with you soon.',
        tooMany: 'You have called a few times. Wait a minute, then try again.',
        off: 'This table is not taking staff calls right now. Please ask at the counter.',
        invalid: 'This table’s QR no longer works. Please ask at the counter.',
        failed: 'The call did not go through. Try again.',
      },
      // A dish's struck-through MRP (display only — the price shown first is what is paid).
      savingPercent: '{pct}% off',
      savingAmount: '{amount} off',
      originalPrice: 'Original price {amount}',
      // Venue and dish videos — an uploaded clip or a YouTube link.
      watchVideo: 'Watch video',
      videoTitle: 'Video {n} of {name}',
      watchOnYoutube: 'Watch on YouTube',
      videos: 'Videos',
      // Printed at the foot of the menu — Indian food law asks every menu to show it.
      fssai: 'FSSAI Lic. No. {number}',
      // The menu's search box and its collapsible sections (mWeb + native).
      menuSearch: {
        label: 'Search the menu',
        placeholder: 'Search dishes',
        noResults: 'No dishes match "{query}".',
        expandAll: 'Expand all',
        collapseAll: 'Collapse all',
        otherSection: 'More dishes',
        sectionCount: {
          one: '{count} item',
          other: '{count} items',
        },
      },
      // The venue's food rating — one rating per served order, so it is the venue's, not a dish's.
      rating: {
        summary: '{average} ({count})',
        label: 'Food rated {average} out of 5 by {count} guests',
      },
      // A dish's own page, opened from its name on the menu.
      item: {
        title: 'Dish details',
        notFound: 'This dish is no longer on the menu.',
        loadFailed: 'This dish could not be loaded.',
      },
      // "Your Food Orders" — the account menu's Food section, and the venue menu's running orders.
      myOrders: {
        sidebarTitle: 'Food',
        sidebarLabel: 'Your Food Orders',
        title: 'Your Food Orders',
        current: 'Current Orders',
        past: 'Past Food Orders',
        currentEmpty: 'No food orders in progress right now.',
        pastEmpty: 'Your finished food orders will show here.',
        loadFailed: 'Your food orders could not be loaded.',
        loadMore: 'Show more',
        itemLine: '{qty} × {name}',
        signInHint: 'Sign in to see your food orders on every device. Orders placed on this device show here either way.',
        viewAll: 'Your Food Orders',
      },
      cart: {
        title: 'Your order',
        qtyPrice: '{qty} × {price}',
        subtotal: 'Subtotal',
        discount: 'QR order discount ({pct}%)',
        total: 'Total',
        dropped: 'No longer available and removed from your cart: {names}.',
        belowMinimum: 'This order is too small to pay online.',
        couponLine: 'Coupon {code} ({pct}%)',
        // GST: a line added before the total, or a note under it when the menu prices already include it.
        gstAdded: 'GST ({pct}%)',
        gstIncluded: 'Includes {amount} GST ({pct}%)',
      },
      // The venue's own coupon on a food order (mWeb + native). The venue
      // creates the code and funds the discount; the server prices it.
      coupon: {
        label: 'Coupon code',
        placeholder: 'Enter a coupon code',
        apply: 'Apply',
        applying: 'Checking',
        remove: 'Remove coupon {code}',
        applied: 'Coupon {code} applied — you save {amount}',
        removed: 'Coupon removed',
        unmet: 'Add {amount} more to use this coupon.',
        offersTitle: 'Available coupons',
        offerPct: '{pct}% off',
        offerMin: 'On orders above {amount}',
        offerUntil: 'Valid till {date}',
        offerApply: 'Apply {code}',
        failed: 'We could not check this coupon. Please try again.',
        rejected: {
          invalid: 'This coupon code is not valid here.',
          notStarted: 'This coupon is not active yet.',
          expired: 'This coupon has expired.',
          minOrder: 'Your order is below the minimum for this coupon.',
          usageLimit: 'This coupon has been fully used.',
          perPerson: 'You have already used this coupon as many times as it allows.',
          noDiscount: 'This coupon adds nothing to the discount you already have.',
        },
      },
      checkout: {
        title: 'Your details',
        name: 'Your name',
        phone: 'Mobile number',
        phoneHint: 'The venue may call this number about your order.',
        table: 'Table or seat',
        tableHint: 'Optional — helps the venue bring your order to you.',
        note: 'Note for the kitchen',
        noteHint: 'Optional',
        nameRequired: 'Enter your name',
        nameTooLong: 'Keep your name under {max} characters',
        phoneInvalid: 'Enter a valid 10-digit mobile number',
        tableTooLong: 'Keep the table or seat under {max} characters',
        noteTooLong: 'Keep the note under {max} characters',
        pay: 'Pay {total}',
        subscribe: 'Tell me about events at {venue}',
        subscribeHint: 'We will send you a WhatsApp message when a new pod is announced here. You can stop it at any time.',
      },
      errors: {
        closed: 'This venue is not taking food orders right now. You can still browse the menu.',
        itemUnavailable: 'A dish in your cart is no longer available. We have updated your cart — please check it and try again.',
        badInput: 'Please check your order details and try again.',
        conflict: 'Your order is still being set up. Please try again in a moment.',
        rateLimited: 'Too many attempts. Please wait a moment and try again.',
        forbidden: 'This order link is not valid.',
        ownVenue: 'You cannot order from your own venue.',
        badRequest: 'We could not confirm this payment. If money was deducted, it will show here shortly.',
        notFound: 'We could not find this order.',
        generic: 'Something went wrong with your order. Please try again.',
        couponRejected: 'This coupon can no longer be used. Remove it or try another code.',
      },
      status: {
        placed: 'Placed',
        accepted: 'Accepted',
        preparing: 'Preparing',
        ready: 'Ready',
        served: 'Served',
        cancelled: 'Cancelled',
      },
      payment: {
        pending: 'Payment pending',
        paid: 'Paid',
        failed: 'Payment failed',
        refundPending: 'Refund in progress',
        refunded: 'Refunded',
      },
      diet: {
        veg: 'Vegetarian',
        nonVeg: 'Non-vegetarian',
        egg: 'Contains egg',
        vegan: 'Vegan',
      },
      spice: {
        none: 'Not spicy',
        mild: 'Mild',
        medium: 'Medium spicy',
        hot: 'Hot',
        extraHot: 'Extra hot',
      },
      order: {
        title: 'Your order',
        orderNo: 'Order {orderNo}',
        progress: 'Order progress',
        statusNow: 'Order status: {status}',
        waitingPayment: 'Waiting for payment confirmation',
        waitingPaymentBody: 'If you have already paid, this page updates on its own in a few seconds.',
        payNow: 'Pay now',
        retryPayment: 'Retry payment',
        paymentFailedBody: 'This payment did not go through, so the kitchen has not received the order.',
        cancelledTitle: 'This order was cancelled',
        cancelReason: 'Reason: {reason}',
        refundPending: 'Your refund is on its way.',
        refunded: 'Your payment has been refunded.',
        items: 'Items',
        details: 'Order details',
        paymentStatus: 'Payment',
        name: 'Name',
        table: 'Table or seat',
        note: 'Note',
        placedAt: 'Placed',
        backToMenu: 'Back to menu',
        notFound: 'We could not find this order. The link may be incomplete or no longer valid.',
        loadFailed: 'We could not load this order.',
        gstin: 'Venue GSTIN',
        venueAddress: 'Venue address',
        events: 'Events at this venue',
        subscribed: 'You will hear about new events at this venue on WhatsApp.',
      },
      invoice: {
        title: 'Invoice',
        hint: 'Issued by {venue} for this order.',
        download: 'Download invoice',
        preparing: 'Preparing invoice…',
        failed: 'We could not prepare your invoice. Please try again.',
        noShareSheet: 'This device cannot save files from here. Open this order on the web to download the invoice.',
      },
      feedback: {
        title: 'How was the food?',
        subtitle: 'Your rating goes to {venue}. It takes a few seconds.',
        rating: 'Your rating',
        stars: '{count} out of 5 stars',
        comment: 'Tell the venue more',
        commentHint: 'Optional — up to {max} characters',
        photos: 'Photos',
        photosHint: 'Optional — up to {max} photos of your order',
        addPhoto: 'Add photo',
        takePhoto: 'Take photo',
        chooseFromLibrary: 'Choose from library',
        cameraPermissionNeeded: 'Camera access is needed to take a photo. Allow it in your phone settings, or choose one from your library.',
        removePhoto: 'Remove photo {number}',
        photoAlt: 'Feedback photo {number}',
        uploading: 'Uploading photo…',
        uploadFailed: 'We could not upload that photo. Please try again.',
        submit: 'Send feedback',
        submitFailed: 'We could not send your feedback. Please try again.',
        alreadyRated: 'This order has already been rated.',
        thanksTitle: 'Thanks for your feedback',
        yourRating: 'You rated this order {rating} out of 5.',
        ratingRequired: 'Choose a rating from 1 to 5 stars',
        commentTooLong: 'Keep your feedback under {max} characters',
        tooManyPhotos: 'You can add up to {max} photos',
      },
    },
    venueHealth: {
      venueHealth: 'Venue health',
    },
    venueManage: {
      venueHealth: 'Venue Health',
      venueStudio: 'Venue Studio',
    },
    // The venue partner menu's two calendar rows — native renders the same keys.
    // Partner studio OPTIONS (@duncit/utils studio-options) — the one
    // highlighted sidebar entry per studio, and the Options page it opens.
    // mWeb, native and the Partner console all render these keys.
    studioOptions: {
      venueEntry: 'Venue Options',
      venueEntryHint: 'Everything for your venues in one place',
      hostEntry: 'Host Options',
      hostEntryHint: 'Everything for your pods in one place',
      clubEntry: 'Club Options',
      clubEntryHint: 'Everything for your clubs in one place',
      brandEntry: 'Brand Options',
      brandEntryHint: 'Everything for your brands in one place',
      // The ONE sidebar entry every partner gets, and the role switcher at the
      // top of the Studio page it opens (@duncit/utils studio-switcher).
      roleSwitcherLabel: 'Choose a role',
      roleHost: 'Host',
      roleVenue: 'Venue',
      roleClub: 'Club Admin',
      roleBrand: 'Brand',
      // Shown when an account whose email is not verified opens the Host,
      // Venue or Club Admin studio (@duncit/utils STUDIO_EMAIL_GATE_KEYS).
      emailGateTitle: 'Verify your email first',
      emailGateBody: 'Host, Venue and Club Admin options open once your email address is verified. Verify it from your profile, then come back here.',
      emailGateAction: 'Verify email',
      emailGateDismiss: 'Not now',
      dashboard: 'Dashboard',
      venueDashboardHint: 'Bookings, earnings and requests at a glance',
      hostDashboardHint: 'Earnings, pods and insights at a glance',
      clubDashboardHint: 'Members, pods and growth across your clubs',
      brandDashboardHint: 'Products, stock and sales at a glance',
      yourVenues: 'Your Venues',
      yourVenuesHint: 'Add a venue or edit the ones you run',
      venuePlans: 'Plans',
      venuePlansHint: 'The plan each venue is on, and what it opens',
      venueFeatures: 'Choose features',
      venueFeaturesHint: 'Keep what you use, switch off the rest',
      workshopEventRequests: 'Workshop & Event Requests',
      workshopEventRequestsHint: 'Accept, reject or counter what members ask for at your venue',
      autoPods: 'Auto Pods',
      venueAutoPodsHint: 'Pods Duncit offers to run in your free slots',
      hostAutoPodsHint: 'Ready-made pods you can claim and host',
      clubAutoPodsHint: 'Ready-made pods for your clubs',
      // How a venue is set up — Partner console pages of their own.
      venueCalendar: 'Calendar',
      venueCalendarHint: 'Bookings, blocked dates and holidays by month',
      typeCapacity: 'Type & Capacity',
      typeCapacityHint: 'What your venue is, and the tables, halls and areas in it',
      openingHours: 'Opening hours',
      openingHoursHint: 'When you open and close, and your weekly day off',
      amenities: 'Amenities & Security',
      amenitiesHint: 'Facilities, amenities and safety at your venue',
      leaves: 'Leaves & Holidays',
      leavesHint: 'Dates your venue is closed and never bookable',
      venueFees: 'Fees & Minimum Spend',
      venueFeesHint: 'Booking offers, minimum spend, cleaning and pet fees, deposit and GST',
      priceRules: 'Price Rules',
      priceRulesHint: 'Weekday surcharges, date overrides and date ranges',
      foodSettings: 'Food Settings',
      foodSettingsHint: 'Serving food, licences, online ordering, GST number and tables',
      smartLiveDesk: 'Live Desk',
      smartLiveDeskHint: 'Who is inside, which tables are busy and what is selling, right now',
      smartPos: 'POS counter',
      smartPosHint: 'Ring up bills and take UPI, cash or card at the counter',
      smartKitchen: 'Kitchen orders',
      smartKitchenHint: 'Every order the kitchen is making, from new to served',
      smartTables: 'Tables',
      smartTablesHint: 'Your floor: which tables are free, busy or need cleaning',
      smartDevices: 'Phones and tablets',
      smartDevicesHint: 'Pair staff phones and tablets for the counter, kitchen or cameras',
      smartCameras: 'Cameras',
      smartCamerasHint: 'Count guests and watch tables with your phones and CCTV',
      smartInsights: 'Reports',
      smartInsightsHint: 'Sales, visitors and busy hours for any period',
      smartPosSettings: 'POS settings',
      smartPosSettingsHint: 'Counters, payment methods, discounts and bill printing',
      smartReputation: 'Reviews & ratings',
      smartReputationHint: 'Review QR, Duncit feedback, complaints and your Google reviews',
      venueSettings: 'Venue Settings',
      venueSettingsHint: 'Cancellation policy for bookings at your venue',
      venueEarnings: 'Venue Earnings',
      venueEarningsHint: 'What your slots earned and your payouts',
      publishVenue: 'Publish Your Venue',
      publishVenueHint: 'A public page, link and QR code for your venue',
      bannerKit: 'Banner Kit',
      venueBannerKitHint: 'Logo, Instagram, photos and colours for your pod banners',
      hostBannerKitHint: 'Your photos, Instagram and past events for your pod banners',
      banners: 'Banners',
      bannersHint: 'Make Instagram banners for your upcoming pods',
      foodDashboard: 'Food Dashboard',
      foodDashboardHint: 'Food orders, revenue, ratings and scans at a glance',
      foodMenu: 'Food Menu',
      foodMenuHint: 'The dishes guests can order, with prices and photos',
      foodOrders: 'Food Orders',
      foodOrdersHint: 'Orders guests placed from your venue QR',
      foodCoupons: 'Food Coupons',
      foodCouponsHint: 'Coupon codes for food orders at your venue',
      rentedItems: 'Rented Items',
      rentedItemsHint: 'What guests can rent with their pod, and the items to mark back',
      venuePods: 'Pods at Your Venue',
      venuePodsHint: 'Upcoming, live now and past pods',
      venueChat: 'Venue Chat',
      venueChatHint: 'Your conversations with the hosts of pods at your venues',
      changeRequests: 'Change Requests',
      changeRequestsHint: 'Date, time or venue changes waiting on you',
      podRequestsFromHosts: 'Pod Requests From Hosts',
      podRequestsFromHostsHint: 'Hosts asking to run a pod at your venue',
      podRequestsFromVenues: 'Pod Requests From Venues',
      podRequestsFromVenuesHint: 'Venues asking you to host a pod there',
      eventRequests: 'Event Requests',
      hostEventRequestsHint: 'Members asking you to host an event',
      nearbyHosts: 'Search Nearby Hosts',
      nearbyHostsHint: 'Find hosts near your venue and invite them',
      nearbyVenues: 'Search Nearby Venues',
      nearbyVenuesHint: 'Find venues near you and send a request',
      yourPods: 'Your Pods',
      yourPodsHint: 'Your published pods: upcoming, live and past',
      requestedPods: 'Requested Pods',
      requestedPodsHint: 'Waiting for a venue, or turned down',
      draftPods: 'Draft Pods',
      draftPodsHint: 'Pods you started but did not publish',
      createPod: 'Create a Pod',
      createPodHint: 'Start a new pod in a few steps',
      publishHost: 'Publish Your Host Page',
      publishHostHint: 'A public page, link and QR code for you as a host',
      hostShare: 'Host Share',
      hostShareHint: 'Your payout from every completed pod',
      hostCategories: 'Your Categories',
      hostCategoriesHint: 'Categories you host, and applying for more',
      yourClubs: 'Your Clubs',
      yourClubsHint: 'The clubs you run, their pods and pages',
      podMonitoring: 'Pod Monitoring (AI)',
      podMonitoringHint: 'AI checks on what is said and shared in your pods',
      yourBrands: 'Your Brands',
      yourBrandsHint: 'Your brands and their products',
      integrations: 'Integrations',
      integrationsHint: 'Payment and shipping accounts for your brands',
      productReturns: 'Product Returns',
      productReturnsHint: 'Return requests from your buyers',
      deletionRefunds: 'Deletion Refunds',
      deletionRefundsHint: 'Buyers refunded when you deleted a brand or product — who, how much and the refund status',
      brandOrders: 'Brand Orders',
      brandOrdersHint: 'Pod Shop orders for your brands: ship, track, print labels',
      brandWarehouses: 'ShipRocket Pickup Addresses',
      brandWarehousesHint: 'Your pickup addresses, synced with ShipRocket',
      verification: 'Verification',
      verificationHint: 'Identity, address and email checks',
      withdrawal: 'Withdrawal',
      withdrawalHint: 'Your balance, withdrawals and payouts',
      // The Options page and the pages it opens.
      selectedVenue: 'Venue',
      selectVenueHint: 'Every venue option opens for this venue',
      noVenuesYet: 'You have no venues yet.',
      addVenue: 'Add a venue',
      editVenue: 'Edit',
      podsUpcoming: 'Upcoming',
      podsCurrent: 'Current',
      podsPast: 'Past',
      noPodsUpcoming: 'No upcoming pods at this venue.',
      noPodsCurrent: 'No pod is running at this venue right now.',
      noPodsPast: 'No past pods at this venue yet.',
      publishNeedsApproval: 'Your venue can be published once it is approved.',
    },
    // Brand Studio → Brand Orders (mWeb /products/orders, native BrandOrders):
    // the brand's Pod Shop orders and what it can do with each one.
    brandOrders: {
      searchLabel: 'Search order no., buyer or AWB',
      statusAll: 'All',
      statusFilterLabel: 'Filter orders by status',
      empty: 'No Pod Shop orders for your brands yet.',
      emptyFiltered: 'No orders match this search or status.',
      loadFailed: 'Could not load your orders. Try again.',
      retry: 'Try again',
      orderNo: 'Order #{no}',
      itemsCount: {
        one: '{count} item',
        other: '{count} items',
      },
      awb: 'AWB {awb}',
      noAwb: 'No AWB yet',
      pageOf: 'Page {page} of {pages}',
      previousPage: 'Previous page',
      nextPage: 'Next page',
      openOrder: 'Open order {no}',
      detailTitle: 'Order details',
      notFound: 'This order could not be found.',
      placedOn: 'Placed {date}',
      buyer: 'Buyer',
      progress: 'Progress',
      items: 'Items',
      total: 'Total',
      shipTo: 'Ship to',
      noShipTo: 'This order has no delivery address yet.',
      pickupOrder: 'The buyer collects this order at a pickup point, so there is nothing to ship.',
      shipment: 'Shipment',
      courier: 'Courier',
      awbLabel: 'AWB',
      trackingStatus: 'Tracking',
      trackShipment: 'Track shipment',
      notBooked: 'Not booked with ShipRocket yet.',
      bookingFailed: 'Booking stopped: {error}',
      cancelled: 'This order was cancelled, so there is nothing to do here.',
      actions: 'Actions',
      book: 'Book shipment',
      retryBooking: 'Retry booking',
      booked: 'Shipment booked with ShipRocket.',
      fixAddress: 'Fix address',
      addressTitle: 'Fix delivery address',
      addressHint: 'Correct the address before the shipment is booked. The courier gets exactly what you save here.',
      recipientName: 'Recipient name',
      phone: 'Phone',
      saveAddress: 'Save address',
      addressSaved: 'Delivery address updated.',
      documents: 'Documents',
      documentsHint: 'Label, invoice, manifest',
      documentLabel: 'Label',
      documentInvoice: 'Invoice',
      documentManifest: 'Manifest',
      printLabel: 'Print label',
      downloadLabel: 'Download label',
      printInvoice: 'Print invoice',
      downloadInvoice: 'Download invoice',
      printManifest: 'Print manifest',
      downloadManifest: 'Download manifest',
      openInShiprocket: 'Open in ShipRocket',
      openInShiprocketHint: 'Opens this order in your brand’s ShipRocket account.',
      shiprocketOrderId: 'ShipRocket order ID',
      shipmentId: 'Shipment ID',
      etd: 'Expected delivery',
      pickupScheduled: 'Pickup scheduled',
      noShareSheet: 'This device cannot save or share files.',
      refreshTracking: 'Refresh tracking',
      trackingRefreshed: 'Tracking updated.',
      actionFailed: 'That did not work. Try again.',
    },
    // Brand Studio → ShipRocket Warehouses (mWeb /products/warehouses, native
    // BrandWarehouses): a brand's pickup addresses and their ShipRocket standing.
    brandWarehouses: {
      brand: 'Brand',
      noBrands: 'You have no brands yet. Add one from Your Brands.',
      empty: 'This brand has no pickup addresses yet.',
      loadFailed: 'Could not load the pickup addresses. Try again.',
      retry: 'Try again',
      isDefault: 'Default',
      reviewPending: 'Awaiting approval',
      reviewApproved: 'Approved',
      reviewRejected: 'Rejected',
      stateRegistered: 'Registered with ShipRocket',
      stateAwaitingVerification: 'Awaiting verification in ShipRocket',
      stateNotInShiprocket: 'Not in ShipRocket',
      sync: 'Sync with ShipRocket',
      syncing: 'Syncing with ShipRocket…',
      synced: 'Synced with ShipRocket.',
      adopted: {
        one: '{count} pickup address taken in from your ShipRocket account.',
        other: '{count} pickup addresses taken in from your ShipRocket account.',
      },
      syncFailed: 'ShipRocket could not be read: {error}',
      manage: 'Add or edit addresses',
      manageHint: 'Add, edit or remove pickup addresses in the brand settings.',
    },
    // The partner studio menu (@duncit/utils studio-nav): the same groups the
    // Partner console's studios use. mWeb and native render these keys.
    studioNav: {
      dashboardGroup: 'Dashboard',
      dashboard: 'Dashboard',
      podsGroup: 'Pods',
      yourPods: 'Your Pods',
      autoPods: 'Auto Pods',
      clubsGroup: 'Clubs',
      yourClubs: 'Your Clubs',
      venuesGroup: 'Venues',
      venueEarnings: 'Venue Earnings',
      slotRequests: 'Slot Requests',
      requestsGroup: 'Requests',
      podRequests: 'Pod Requests',
      changeRequests: 'Change Requests',
      nearbyVenues: 'Search Nearby Venues',
      nearbyHosts: 'Search Nearby Hosts',
      withdrawalGroup: 'Earnings',
      withdrawal: 'Withdrawal',
    },
    // The words beside each studio mode (mWeb studio-mode STUDIO_LABEL_KEY): the
    // sidebar's list of studios.
    studioMode: {
      user: 'User',
      host: 'Host Studio',
      venue: 'Venue Studio',
      ecomm: 'Brand Studio',
      club: 'Club Admin',
      switchTo: 'Switch to {mode}',
      // The sidebar's "Using Duncit as" list, under the profile.
      heading: 'Using Duncit as',
      userHint: 'Explore and join pods',
      hostHint: 'Your pods, guests and earnings',
      venueHint: 'Requests, slots and earnings',
      ecommHint: 'Products and orders',
      clubHint: 'Your clubs and members',
      showMore: 'Show more ({count})',
      showLess: 'Show less',
    },
    venueMenu: {
      availability: 'Availability Calendar',
      settings: 'Venue Settings',
    },
    // The club admin menu's two rows after Club Studio — native renders the
    // same keys (rule 27). The pages themselves speak `clubAdmin.*`, which the
    // Partners console shares; only this app-side chrome lives here.
    clubMenu: {
      dashboard: 'Club Dashboard',
      monitoring: 'Pod Monitoring (AI)',
    },
    // Club Studio's "Your clubs" list and its quick actions.
    clubStudio: {
      yourClubs: 'Your clubs',
      yourClubsSubtitle: 'Clubs you administer — open one for its pods, or edit its page.',
      openPods: 'Pods',
      editClub: 'Edit club',
      noClubs: 'No clubs are assigned to you yet.',
      dashboardAction: 'Club dashboard',
      monitoringAction: 'Pod monitoring (AI)',
      // The paged lists (club pods, pod monitoring) fetch one more page on tap.
      loadMore: 'Load more',
    },
    // The native club editor's own copy. Its field labels are the shared
    // clubForm.* namespace, but the Tamagui form checks its own Zod rules —
    // @duncit/club-form is an MUI build the app does not depend on — so the
    // messages those rules stop a person with live here.
    clubEdit: {
      faqs: 'FAQs',
      question: 'Question',
      addFaq: 'Add FAQ',
      saveFailed: 'Could not save the club. Please try again.',
      validation: {
        nameRequired: 'Club name is required',
        descriptionRequired: 'A short description is required',
        communityLinkRequired: 'WhatsApp community link is required',
        groupLinkRequired: 'WhatsApp group link is required',
        linkInvalid: 'Enter a valid link (https://…)',
        whoWeAreRequired: 'Add at least one "Who we are" point',
        whatWeDoRequired: 'Add at least one "What we do" point',
        perksRequired: 'Add at least one perk',
        valuesRequired: 'Add at least one value',
        imageRequired: 'Add at least one feature image',
        faqIncomplete: 'Each FAQ needs both a question and an answer',
        // The category and location picks. Word for word what
        // @duncit/club-form's `makeClubSchema` says, because the two forms save
        // the same club through the same mutation (rule 27).
        superCategoryRequired: 'Select a super category',
        subCategoryRequired: 'Select a sub category',
        locationRequired: 'Select the club location',
      },
    },
    venueManagePage: {
      listYourSpace: 'List your space, run events, get discovered',
      listed: 'Listed',
      newVenue: 'New venue',
      status: 'Status',
      switchYourVenue: 'Switch your venue',
      untitledVenue: 'Untitled venue',
      yourVenues: 'Your venues',
      // The "Slot earnings" strip, fed by venueOwnerStats for the selected venue.
      slotEarnings: 'Slot earnings',
      potentialEarning: 'Potential earning',
      bookedEarning: 'Booked earning',
      upcomingSlots: 'Upcoming slots',
      bookedSlots: 'Booked slots',
      pendingRequests: 'Pending requests',
      totalCapacity: 'Total capacity',
      // The quick-actions row under the strip.
      availabilityAction: 'Availability calendar',
      settingsAction: 'Venue settings',
      slotRequestsAction: 'Slot requests',
      slotRequestsPending: '{count} pending',
      approvalNeededForAvailability: 'The availability calendar opens once this venue is approved.',
    },
    // /venues/availability — the calendar the shared editor renders (rule 27).
    venueAvailabilityPage: {
      subtitle:
        'Pick a date to add or manage time slots. Hosts only see your Available slots when creating a pod.',
      noVenues: 'Register a venue first — availability belongs to a venue you own.',
      approvalRequired: 'Availability is only editable once your venue is approved (current status: {status}).',
    },
    // /venues/settings — the cancellation policy page chrome; the form's own
    // copy is the shared venueSettings.* namespace.
    venueSettingsPage: {
      title: 'Venue settings',
      subtitle: 'Rules that apply to bookings at your venue.',
      noVenues: 'Register a venue first — settings apply to a venue you own.',
    },
    // Venue Studio's per-pod actions: the cancel dialog and the detail sheet.
    venuePods: {
      cancelPod: 'Cancel pod',
      cancelTitle: 'Cancel this pod?',
      reason: 'Reason (shared with attendees)',
      reasonRequired: 'Give a reason of at least 5 characters',
      penaltyUnknown: "Cancelling this pod will reduce this venue's Account Health.",
      penaltyNone: 'Cancelling this pod cannot be undone.',
      penaltyPoints: "Cancelling this pod will reduce this venue's Account Health by {penalty} {unit}.",
      point: 'point',
      points: 'points',
      refundsNote:
        'Every attendee who paid for this pod is refunded, and everyone booked in is emailed that the pod is cancelled. This cannot be undone.',
      alreadyCancelled: 'This pod is already cancelled.',
      alreadyStarted: 'This pod has already started, so it can no longer be cancelled.',
      alreadyFinished: 'This pod has already finished.',
      cancelled: "Pod cancelled — {refunds}. This venue's Account Health is now {score}.",
      refundedOne: '1 payment refunded',
      refundedMany: '{count} payments refunded',
      keepPod: 'Keep pod',
      cancelling: 'Cancelling…',
      attendees: 'Attendees',
      noAttendees: 'No attendees yet.',
      podDetails: 'Pod details',
      hosts: 'Hosts',
      when: 'When',
      venue: 'Venue',
      spots: 'Spots',
      price: 'Price',
      askClubAdminHelp: 'Ask the club admin for help',
    },
    venueMapPreview: {
      mapPreview: 'Map preview',
    },
    venueRequestToast: {
      // The card that stays at the foot of the app while a venue owner has
      // booking requests to answer.
      region: 'Booking requests waiting for your answer',
      titleOne: 'A new booking request has come',
      titleMany: '{count} new booking requests',
      viewDetails: 'View details',
      listLabel: 'Waiting booking requests',
      open: 'View details of {pod} at {venue}',
      autoCancel: 'Auto-cancels when the time ends',
      timeLeft: 'Time left',
    },
    hostRequestToast: {
      // The card on a host's home page (and its sheet) when a venue request was
      // countered, rejected, or cancelled because nobody answered in time.
      region: 'Updates on your venue requests',
      titleCountered: 'The venue sent a counter offer',
      titleRejected: 'The venue rejected your request',
      titleExpired: 'Request auto-cancelled: time ran out',
      titleMany: '{count} updates on your venue requests',
      captionCountered: 'Reply before the time ends',
      captionRejected: 'Pick another venue and send it again',
      captionExpired: 'No reply came in time. Send it again',
      actionCountered: 'Reply or change venue',
      actionDeclined: 'Choose another venue',
      listLabel: 'Venue request updates',
      open: 'Open {pod} at {venue}',
      tagCountered: 'Counter offer',
      tagRejected: 'Rejected',
      tagExpired: 'Auto-cancelled',
      reasonLabel: 'Reason: {reason}',
      youPay: 'You pay {amount}',
      chooseVenue: 'Choose a different venue',
      requestPage: 'Open the slot request page',
      quickTitle: 'Send to another venue',
      quickHint: 'Your last offer is filled in. Pick a venue and a time.',
      rejectFirstNote: 'Sending this declines the counter offer from {venue}.',
      counterReleased: 'The counter offer is declined, but your new request has not gone out. Fix the problem below and send again.',
      quickSend: 'Send request',
      moreOptions: 'More options',
      sent: 'Request sent to the venue',
      checkFailed: 'This venue cannot take the request. Pick another time or venue.',
      loadFailed: 'Could not load this request. Try again.',
    },
    venueSlotRequests: {
      allVenues: 'All venues',
      approve: 'Approve',
      // The approve confirmation names the pod, the venue and the slot window,
      // so the owner reads what goes live before it does.
      approveMessage:
        '{pod} goes live at {venue} for {slot}. The host and everyone who joins will be told.',
      approveThisBooking: 'Approve this booking?',
      awaitingDecision: 'Awaiting decision',
      contact: 'Contact',
      decline: 'Decline',
      declineMessage:
        'The slot opens again and the host is told. A reason helps them ask better next time.',
      declineThisBooking: 'Decline this booking?',
      empty:
        'No pending slot requests right now. New ones appear here the moment a host books one of your slots.',
      // A free pod's venue charges are settled with the host directly, off the
      // platform — shown instead of the slot price.
      freePodNotice:
        'Please coordinate with the host. The host will contact you about your charges. Please do not confirm the slot until the host has called you to discuss or has transferred the amount.',
      freePodTitle: 'This pod is free',
      host: 'Host',
      intro:
        'Hosts who want to run their pod at your venue. A pod only goes live after you approve its slot.',
      requested: 'Requested',
      slot: 'Slot',
      slotPrice: 'Slot price',
    },
    verification: {
      addressLine2Optional: 'Address line 2 (optional)',
      apartmentLandmark: 'Apartment, landmark',
      couldNotSubmitTheAddress: 'Could not submit the address.',
      couldNotSubmitTheDocument: 'Could not submit the document.',
      countryOptional: 'Country (optional)',
      eG400001: 'e.g. 400001',
      eGIndia: 'e.g. India',
      eGMaharashtra: 'e.g. Maharashtra',
      eGMumbai: 'e.g. Mumbai',
      houseStreet: 'House / street',
      submitAddress: 'Submit address',
      uploadPdf: 'Upload PDF',
      uploadPhoto: 'Upload photo',
    },
    confirm: {
      areYouSure: 'Are you sure?',
      confirm: 'Confirm',
    },
    health: {
      accountHealth: 'Account Health',
    },
    venueChat: {
      chatWithVenue: 'Chat with venue',
      chatWithHost: 'Chat with host',
      emptyHost: 'Start the conversation with the venue',
      emptyVenue: 'Start the conversation with the host',
      unavailable: "This chat is not available. Only this pod's hosts and its venue can open it.",
      loadFailed: 'Could not load this chat.',
      retry: 'Try again',
      sendFailed: 'Could not send your message.',
      joinFailed: 'Live updates are paused. New messages show when you reopen the chat.',
      // The inbox listing every thread of the owner's venues (Partners, mWeb, app).
      inboxTitle: 'Venue Chat',
      inboxSubtitle: 'Every conversation with the hosts of pods at your venues.',
      inboxEmpty: 'No chats yet. Conversations with the hosts of pods at your venues show here.',
      inboxLoadFailed: 'Could not load your chats.',
      photo: 'Photo',
      noMessagesYet: 'No messages yet',
      unread: '{n} unread',
      showMore: 'Show more',
      // "Send a new offer" on a declined offer line reads the pod first; this is when that read fails.
      newOfferFailed: 'Could not open a new offer. Please try again.',
    },
    splash: {
      findYourTribeJoinPodsMeet:'Find your tribe. Join pods, meet locals, share moments.',
      // The boot splash's loading lines, one after another (mWeb + app).
      finding: 'Finding your people…',
      planning: 'Lining up plans…',
      joining: 'Almost party time…',
    },
    // Tutorials (/tutorials on mWeb, the Tutorials screen on native): short
    // how-to videos authored in the Support portal.
    tutorials: {
      title: 'Learnings',
      subtitle: 'Short videos that show you how Duncit works',
      searchLabel: 'Search learnings',
      searchPlaceholder: 'Search learnings',
      clearSearch: 'Clear search',
      topicsLabel: 'Topics',
      allTopics: 'All',
      languageLabel: 'Language',
      languageEnglish: 'English',
      languageHindi: 'Hindi',
      watched: 'Watched',
      watchedA11y: 'You have watched this learning',
      like: 'Like',
      unlike: 'Remove like',
      likesA11y: 'Likes: {count}',
      comment: 'Comment',
      commentsA11y: 'Comments: {count}',
      share: 'Share',
      shareText: 'Watch "{title}" on Duncit',
      shareCopied: 'Link copied',
      shareFailed: "Couldn't share this learning.",
      play: 'Play',
      pause: 'Pause',
      mute: 'Mute',
      unmute: 'Unmute',
      videoLabel: 'Learning video: {title}',
      empty: 'No learnings here yet',
      emptyHint: 'Try another topic or language, or clear the search.',
      clearFilters: 'Clear filters',
      loadFailed: "We couldn't load learnings.",
      retry: 'Try again',
      loadingMore: 'Loading more learnings',
      likeFailed: "Couldn't update your like. Try again.",
      commentsTitle: 'Comments',
      commentsEmpty: 'No comments yet. Be the first to say something.',
      commentsLoadFailed: "Couldn't load comments.",
      loadMoreComments: 'Show more comments',
      commentLabel: 'Your comment',
      commentPlaceholder: 'Add a comment…',
      commentPost: 'Post',
      commentRequired: 'Write a comment first',
      commentTooLong: 'Keep it under {max} characters',
      commentFailed: "Couldn't post your comment.",
      commentDelete: 'Delete comment',
      commentDeleted: 'Comment deleted',
      commentDeleteFailed: "Couldn't delete the comment.",
      // The page's own controls.
      openSearch: 'Search',
      closeSearch: 'Close search',
      openFilters: 'Filters',
      openFiltersCount: 'Filters, {count} on',
      filtersTitle: 'Filter learnings',
      showLabel: 'Show',
      showAll: 'All',
      showSaved: 'Saved',
      showUnwatched: 'Not watched yet',
      showResults: 'Show learnings',
      // The player.
      // Subtitles (EN / HI / off), speed and full screen — the same controls on mWeb and native.
      captions: 'Subtitles',
      audioState: 'Audio: {language}',
      tapForSound: 'Tap for sound',
      captionsState: 'Subtitles: {language}',
      captionsOff: 'Off',
      captionsEn: 'English',
      captionsHi: 'हिन्दी',
      speedState: 'Playback speed: {rate}×',
      speedValue: '{rate}×',
      fullscreen: 'Full screen',
      exitFullscreen: 'Exit full screen',
      seekLabel: 'Position in the video',
      seekValue: '{position} of {duration}',
      replay: 'Watch again',
      previousVideo: 'Previous video',
      nextVideo: 'Next video',
      showMore: 'More',
      showLess: 'Less',
      videoFailed: "This video couldn't be played.",
      // The three-dot menu.
      menuLabel: 'More options',
      menuSave: 'Save learning',
      menuUnsave: 'Remove from saved',
      menuMarkWatched: 'Mark as watched',
      menuWatched: 'Watched',
      menuHelpful: 'Helpful',
      menuNotHelpful: 'Not helpful',
      menuInsights: 'Insights',
      menuDownload: 'Download',
      menuReport: 'Report',
      menuClose: 'Close',
      savedToast: 'Saved to your learnings',
      unsavedToast: 'Removed from saved',
      saveFailed: "Couldn't update your saved learnings. Try again.",
      watchedToast: 'Marked as watched',
      watchedFailed: "Couldn't mark it as watched. Try again.",
      ratedToast: 'Thanks for your feedback',
      rateFailed: "Couldn't save your answer. Try again.",
      downloadStarted: 'Download started',
      downloadFailed: "Couldn't download this video.",
      insightsTitle: 'Insights',
      insightViews: 'Views',
      insightLikes: 'Likes',
      insightComments: 'Comments',
      insightShares: 'Shares',
      insightSaves: 'Saves',
      insightHelpful: 'Helpful',
      insightNotHelpful: 'Not helpful',
      deleteConfirmTitle: 'Delete this comment?',
      deleteConfirmBody: 'It will be removed for everyone.',
      deleteConfirm: 'Delete',
      cancel: 'Cancel',
      member: 'Duncit member',
      close: 'Close',
    },
  },
};
