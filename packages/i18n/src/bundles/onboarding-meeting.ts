import type { NestedCatalogue } from '../catalogue';

/**
 * "Set an onboarding meeting with us" — the five role cards every Duncit
 * website draws (duncit.com, partners, ads, Earn with Duncit and the e-commerce
 * store). Each card opens the matching Earn with Duncit role page at its
 * booking section. Its own namespace so the store can ship these few lines
 * without the whole `website` bundle.
 */
export const ONBOARDING_MEETING_BUNDLE: NestedCatalogue = {
  onboardingMeeting: {
    eyebrow: 'Onboarding meeting',
    heading: 'Set an onboarding meeting with us',
    text: 'Pick what you want to do on Duncit and book a free 30-minute call with our team. We walk you through how it works and what happens next.',
    pointDuration: '30-minute call',
    pointFree: 'Free, no account needed',
    pointSlot: 'Pick a slot that suits you',
    listLabel: 'Choose your role',
    cta: 'Book a call',
    roles: {
      venue: {
        title: 'Venue',
        text: 'Cafes, studios and spaces that want groups in their quiet hours.',
      },
      host: {
        title: 'Host',
        text: 'Run workshops, walks and meetups people book and pay for.',
      },
      clubAdmin: {
        title: 'Club Admin',
        text: 'Lead a community around what you love and earn from its pods.',
      },
      ecomm: {
        title: 'Brand',
        text: 'Sell your products on the Duncit store to engaged communities.',
      },
      freelancer: {
        title: 'Freelancer',
        text: 'Get hired by hosts and clubs for your skills and get paid through Duncit.',
      },
    },
  },
};
