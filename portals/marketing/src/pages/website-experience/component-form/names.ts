import type { Path } from 'react-hook-form';
import type { ExperienceFormValues } from '../types';

export type FormPath = Path<ExperienceFormValues>;

/** The fields of a component are named by the registry, so their place in the form is put together here. */
export const asPath = (path: string): FormPath => path as FormPath;
