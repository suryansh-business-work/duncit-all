import { SUPER_ROLE } from './session';

const TECH_SEATS: readonly string[] = [SUPER_ROLE, 'TECH_MANAGER'];

/** Whether these roles open the whole Tech console, rather than the App Web Simulator alone. */
export const isTechSeat = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => TECH_SEATS.includes(role));
