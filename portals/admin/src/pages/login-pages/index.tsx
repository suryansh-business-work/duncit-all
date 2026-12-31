import { Navigate, useParams } from 'react-router';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { LOGIN_PAGE_APPS, loginPageApp } from './apps';
import DuncitLoginPage from './duncit';
import MemberIntroCard from './duncit/member-intro';
import StudioLoginPage from './studio';
import StudioLoginBackgroundCard from './studio/background';

/**
 * Admin > Login Pages: one page per app (the sidebar lists them), each with
 * the same two things: the background of its sign-in screens and the pictures of
 * its Getting started slides.
 */
export default function LoginPagesPage() {
  const { t } = useTranslation();
  const { app: id } = useParams();
  const entry = loginPageApp(id);
  if (!entry) return <Navigate to={`/login-pages/${LOGIN_PAGE_APPS[0].id}`} replace />;
  const name = t(entry.nameKey);
  return (
    <Stack spacing={3}>
      <Stack spacing={0.5}>
        <Typography variant="h5" component="h1">
          {t('admin.loginPages.title')} · {name}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('admin.loginPages.intro')}
        </Typography>
      </Stack>
      {entry.app ? (
        <Stack key={entry.app} spacing={3}>
          <StudioLoginBackgroundCard app={entry.app} name={name} />
          <StudioLoginPage app={entry.app} name={name} />
        </Stack>
      ) : (
        <>
          <DuncitLoginPage />
          <MemberIntroCard />
        </>
      )}
    </Stack>
  );
}
