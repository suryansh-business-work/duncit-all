import type { NestedCatalogue } from '../catalogue';

/**
 * A guest's side of Reviews & ratings, in mWeb and the Duncit app: the page a
 * review QR opens, the feedback form for a visit Duncit saw happen, the venue's
 * Duncit rating and the person's own feedback history.
 */
export const VENUE_FEEDBACK_BUNDLE: NestedCatalogue = {
  venueFeedback: {
    landing: {
      title: 'How was your time at {venue}?',
      intro: 'Tell us how it went. Every guest gets both choices.',
      google: 'Write a review on Google',
      googleHint: 'Opens Google’s own review page',
      duncit: 'Give Duncit feedback',
      duncitHint: 'Goes to the venue through Duncit',
      notFound: 'This review link does not work any more.',
      noGoogle: 'This venue has not added its Google page yet.',
      signIn: 'Sign in to give Duncit feedback',
      notEndorsed: 'Duncit is not endorsed by or affiliated with Google.',
    },
    form: {
      title: 'Your feedback',
      pick: 'Which visit is this about?',
      overall: 'Overall',
      overallRequired: 'Choose a star rating',
      categories: 'Rate the details (optional)',
      comment: 'Anything else? (optional)',
      commentHint: 'Please do not share phone numbers or other personal details',
      commentTooLong: 'Keep it under {max} characters',
      tags: 'Quick notes',
      followUp: 'The venue may contact me about this feedback',
      submit: 'Send feedback',
      update: 'Update feedback',
      sent: 'Thank you. Your feedback was sent to the venue.',
      failed: 'Your feedback was not sent. Please try again.',
      notEligible: 'You can give feedback here after you check in to a pod at this venue.',
      window: 'Feedback is open for {days} days after your visit.',
      star: '{count} out of 5 stars',
      editing: 'You already gave feedback on this visit. Sending again updates it.',
    },
    tags: {
      friendly: 'Friendly staff',
      clean: 'Clean',
      tasty: 'Tasty food',
      cosy: 'Cosy',
      slow: 'Slow service',
      noisy: 'Too noisy',
      crowded: 'Crowded',
      pricey: 'Pricey',
    },
    categories: {
      FOOD_BEVERAGE: 'Food & drinks',
      SERVICE: 'Service',
      CLEANLINESS: 'Cleanliness',
      AMBIENCE: 'Ambience',
      VALUE: 'Value for money',
      ACCESSIBILITY: 'Accessibility',
    },
    rating: {
      title: 'Duncit rating',
      count: '{count} Duncit ratings',
      none: 'No Duncit ratings yet',
      about: 'From Duncit guests’ feedback and food-order ratings. Google reviews are not part of it.',
      recent: 'Recent feedback',
      rate: 'Rate this venue',
    },
    history: {
      title: 'Your venue feedback',
      empty: 'You have not given any venue feedback yet.',
      open: 'Open venue',
    },
    errors: {
      boundary: 'This page could not load.',
      retry: 'Try again',
    },
  },
};
