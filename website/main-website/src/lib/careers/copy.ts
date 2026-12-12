/**
 * Every line the careers pages print around a job, translated once at build
 * time and embedded in the built page, where the site server and the browser
 * fallback read it from.
 */

export interface CareersCopy {
  apply: string;
  viewDetails: string;
  allRoles: string;
  search: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  any: string;
  openRoles: string;
  noMatches: string;
  noRoles: string;
  loadError: string;
  experience: string;
  salary: string;
  openings: string;
  applyBy: string;
  posted: string;
  applicants: string;
  education: string;
  about: string;
  responsibilities: string;
  requirements: string;
  niceToHave: string;
  skills: string;
  benefits: string;
  hrHeading: string;
  share: string;
  linkCopied: string;
  shareFailed: string;
  closed: string;
  expired: string;
  closedBanner: string;
  expiredBanner: string;
  otherRoles: string;
  metaSuffix: string;
  experienceRange: string;
  experienceFrom: string;
  experienceUpTo: string;
  salaryRange: string;
  salaryFrom: string;
  salaryUpTo: string;
  perMonth: string;
  perYear: string;
  employmentTypes: Record<string, string>;
  workModes: Record<string, string>;
}

export function careersCopy(t: (key: string) => string): CareersCopy {
  return {
    apply: t('website.brand.apply.button'),
    viewDetails: t('website.main.careers.viewDetails'),
    allRoles: t('website.main.careers.allRoles'),
    search: t('website.main.careers.search'),
    department: t('website.main.careers.department'),
    location: t('website.main.careers.location'),
    workMode: t('website.main.careers.workMode'),
    employmentType: t('website.main.careers.employmentType'),
    any: t('website.main.careers.any'),
    openRoles: t('website.main.careers.openRolesCount'),
    noMatches: t('website.main.careers.noMatches'),
    noRoles: t('website.main.careers.noRoles'),
    loadError: t('website.main.careers.loadError'),
    experience: t('website.main.careers.experience'),
    salary: t('website.main.careers.salary'),
    openings: t('website.main.careers.openings'),
    applyBy: t('website.main.careers.applyBy'),
    posted: t('website.main.careers.posted'),
    applicants: t('website.main.careers.applicants'),
    education: t('website.main.careers.education'),
    about: t('website.main.careers.about'),
    responsibilities: t('website.main.careers.responsibilities'),
    requirements: t('website.main.careers.requirements'),
    niceToHave: t('website.main.careers.niceToHave'),
    skills: t('website.main.careers.skills'),
    benefits: t('website.main.careers.benefits'),
    hrHeading: t('website.main.careers.hrHeading'),
    share: t('website.main.careers.share'),
    linkCopied: t('website.main.careers.linkCopied'),
    shareFailed: t('website.main.careers.shareFailed'),
    closed: t('website.main.careers.closed'),
    expired: t('website.main.careers.expired'),
    closedBanner: t('website.main.careers.closedBanner'),
    expiredBanner: t('website.main.careers.expiredBanner'),
    otherRoles: t('website.main.careers.otherRoles'),
    metaSuffix: t('website.main.careers.title'),
    experienceRange: t('website.main.careers.experienceRange'),
    experienceFrom: t('website.main.careers.experienceFrom'),
    experienceUpTo: t('website.main.careers.experienceUpTo'),
    salaryRange: t('website.main.careers.salaryRange'),
    salaryFrom: t('website.main.careers.salaryFrom'),
    salaryUpTo: t('website.main.careers.salaryUpTo'),
    perMonth: t('website.main.careers.perMonth'),
    perYear: t('website.main.careers.perYear'),
    employmentTypes: {
      FULL_TIME: t('website.main.careers.typeFullTime'),
      PART_TIME: t('website.main.careers.typePartTime'),
      INTERNSHIP: t('website.main.careers.typeInternship'),
      CONTRACT: t('website.main.careers.typeContract'),
      FREELANCE: t('website.main.careers.typeFreelance'),
      TEMPORARY: t('website.main.careers.typeTemporary'),
    },
    workModes: {
      ON_SITE: t('website.main.careers.modeOnSite'),
      REMOTE: t('website.main.careers.modeRemote'),
      HYBRID: t('website.main.careers.modeHybrid'),
    },
  };
}
