import { gql } from '@/generated/graphql';

/** The active locales (what the language switcher lists); the default one is used until the account names its own. */
export const CrmAppLocalesDocument = gql(`
  query CrmAppLocales {
    publicLocales {
      code
      label
      english_label
      is_rtl
      is_default
    }
  }
`);

/** The admin's date and time patterns and zone — what every portal writes dates in. */
export const CrmAppDateSettingsDocument = gql(`
  query CrmAppDateSettings {
    publicAppSettings {
      date_format
      time_format
      time_zone
    }
  }
`);

/** One locale's catalogue, already merged over the default locale server-side. */
export const CrmAppTranslationsDocument = gql(`
  query CrmAppTranslations($locale: String!) {
    publicTranslations(locale: $locale) {
      key
      value
    }
  }
`);
