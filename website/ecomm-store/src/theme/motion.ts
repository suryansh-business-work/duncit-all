/** Movement for those who did not ask for less of it. */
export const withMotion = <S extends object>(sx: S) => ({ '@media (prefers-reduced-motion: no-preference)': sx });
