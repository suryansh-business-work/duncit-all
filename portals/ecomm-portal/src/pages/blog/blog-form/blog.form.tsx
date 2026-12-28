import { Box, Divider, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import { SeoFields } from '../../../components/form/IdentityFields';
import RhfDateTimeField from '../../../components/form/RhfDateTimeField';
import RhfImageField from '../../../components/form/RhfImageField';
import RhfRichText from '../../../components/form/RhfRichText';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import { TWO_COLUMNS } from '../../../lib/layout';
import type { StoreBlogPost } from '../../../queries/blog';
import { BLOG_COVER_FIT } from '../../home-page/image-presets';
import { makeBlogSchema, toBlogValues, type BlogValues } from './blog.types';

/** Write or edit one post of the pet store's blog. */
export default function BlogForm({ initial, busy, onClose, onSubmit }: Readonly<ListFormProps<StoreBlogPost>>) {
  const { t, form } = useSchemaForm<BlogValues>(makeBlogSchema, toBlogValues(initial));
  const { control, handleSubmit } = form;
  return (
    <FormDialog
      formId="blog-form"
      title={initial ? t('ecommPortal.blog.editTitle') : t('ecommPortal.blog.newTitle')}
      busy={busy}
      onClose={onClose}
      onSubmit={handleSubmit(onSubmit)}
      maxWidth="md"
    >
      <Stack spacing={1} data-testid="blog-form">
        <RhfTextField control={control} name="title" label={t('shell.common.title')} required />
        <Box sx={TWO_COLUMNS}>
          <RhfTextField control={control} name="slug" label={t('ecommPortal.form.slug')} hint={t('ecommPortal.form.slugHint')} />
          <RhfTextField control={control} name="topic" label={t('ecommPortal.blog.topic')} hint={t('ecommPortal.blog.topicHint')} />
        </Box>
        <RhfTextField control={control} name="excerpt" label={t('ecommPortal.blog.excerpt')} hint={t('ecommPortal.blog.excerptHint')} multiline minRows={2} />
        <Box sx={TWO_COLUMNS}>
          <RhfImageField control={control} name="image_url" label={t('ecommPortal.blog.cover')} fit={BLOG_COVER_FIT} />
          <RhfImageField control={control} name="dark_image_url" label={t('ecommPortal.form.darkImage')} hint={t('ecommPortal.form.darkImageHint')} fit={BLOG_COVER_FIT} />
        </Box>
        <RhfTextField control={control} name="image_alt" label={t('ecommPortal.form.imageAlt')} hint={t('ecommPortal.form.imageAltHint')} />
        <RhfRichText control={control} name="content_html" label={t('ecommPortal.blog.content')} aiContext="pet care blog post" />
        <RhfDateTimeField control={control} name="published_at" label={t('ecommPortal.blog.published')} hint={t('ecommPortal.blog.publishedHint')} required />
        <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.form.activeHint')} />
        <Divider />
        <SeoFields control={control} />
      </Stack>
    </FormDialog>
  );
}
