import { formatDateTime, useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { clock } from '../shared/format';
import { ACTOR_KEY, labelOf } from '../shared/labels';
import { LANGUAGE_KEY } from '../studio/options';
import { TARGET_KEY } from './labels';
import type { PublicationDetail } from './queries';

const time = (value: string | null | undefined) => value && formatDateTime(value);

/** What is published, for whom, and everybody who had a hand in it. */
export default function PublicationFacts({ publication }: Readonly<{ publication: PublicationDetail }>) {
  const { t } = useTranslation();
  const requestedBy = t('simulatorStudio.publish.requestedAs', {
    vars: { name: publication.requested_by_name, kind: labelOf(ACTOR_KEY, publication.requested_kind, t) },
  });
  return (
    <Facts
      items={[
        { label: t('shell.common.title'), value: publication.title, wide: true },
        { label: t('shell.common.description'), value: publication.description, wide: true },
        { label: t('simulatorStudio.generation.socialCaption'), value: publication.caption, wide: true },
        { label: t('simulatorStudio.publish.target'), value: labelOf(TARGET_KEY, publication.target, t) },
        { label: t('simulatorStudio.publish.topic'), value: publication.topic },
        { label: t('simulatorStudio.options.language'), value: labelOf(LANGUAGE_KEY, publication.language, t) },
        { label: t('simulatorStudio.recordings.length'), value: clock(publication.duration_ms) },
        { label: t('simulatorStudio.publish.audience'), value: publication.audience },
        { label: t('simulatorStudio.scenarios.role'), value: publication.application_role },
        { label: t('simulatorStudio.publish.appVersion'), value: publication.application_version },
        { label: t('simulatorStudio.scenarios.version'), value: publication.version },
        { label: t('simulatorStudio.publish.requestedBy'), value: requestedBy },
        { label: t('shell.common.created'), value: formatDateTime(publication.created_at) },
        { label: t('simulatorStudio.publish.reviewer'), value: publication.reviewer_name },
        { label: t('simulatorStudio.publish.reviewedAt'), value: time(publication.reviewed_at) },
        { label: t('simulatorStudio.publish.reviewNote'), value: publication.review_note, wide: true },
        { label: t('simulatorStudio.publish.publishedBy'), value: publication.published_by_name },
        { label: t('simulatorStudio.publish.publishedAt'), value: time(publication.published_at) },
        { label: t('simulatorStudio.publish.tutorialId'), value: publication.tutorial_id, mono: true },
        { label: t('simulatorStudio.publish.socialPostId'), value: publication.social_post_id, mono: true },
      ]}
    />
  );
}
