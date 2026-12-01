import type { ComponentInput } from '../shared/wx.component';
import type { OccasionTypeKey } from './wxOccasion.model';

/**
 * Starting points for the occasions the year brings: colours, marks and a
 * greeting each, with the louder pieces there but off. Pictures and logos are
 * the team's own, so a template never has one.
 */

export interface OccasionTemplate {
  key: string;
  name: string;
  description: string;
  occasion_type: OccasionTypeKey;
  components: ComponentInput[];
}

interface Look {
  key: string;
  name: string;
  type: OccasionTypeKey;
  greeting: string;
  popup: string;
  light: string;
  dark: string;
  wash: string;
  shapes: string[];
  colors: string[];
  motion: string;
  garland?: string;
}

/** A light set that is on, and the louder pieces ready to be switched on. */
function componentsOf(look: Look): ComponentInput[] {
  const { shapes, colors } = look;
  return [
    { type: 'GREETING_STRIP', placement: 'TOP_BAR', values: { heading: look.greeting, shapes: shapes.slice(0, 2), colors, theme: 'SITE' } },
    { type: 'ACCENT_COLORS', values: { light_primary: look.light, dark_primary: look.dark } },
    ...(look.garland ? [{ type: 'HEADER_GARLAND' as const, values: { garland_style: look.garland, colors } }] : []),
    { type: 'BACKGROUND', values: { overlay_style: 'GLOW_TOP', overlay_color: look.wash } },
    { type: 'FLOATING_ELEMENTS', enabled: false, values: { shapes, colors, motion: look.motion, intensity: 'LOW' } },
    { type: 'CONFETTI', enabled: false, values: { colors, intensity: 'LOW' } },
    { type: 'GREETING_POPUP', enabled: false, trigger: 'DELAY', delay_seconds: 4, frequency: 'ONCE_PER_PERIOD', frequency_hours: 168, values: { heading: look.greeting, body: look.popup } },
  ];
}

const LOOKS: readonly Look[] = [
  { key: 'diwali', name: 'Diwali', type: 'DIWALI', greeting: 'Happy Diwali from Duncit', popup: 'May your days be bright and your plans be with people you like.', light: '#B45309', dark: '#FBBF24', wash: '#FDE68A', shapes: ['DIYA', 'SPARK', 'MARIGOLD'], colors: ['#F59E0B', '#DC2626', '#FBBF24'], motion: 'RISE', garland: 'MARIGOLD' },
  { key: 'holi', name: 'Holi', type: 'HOLI', greeting: 'Happy Holi from Duncit', popup: 'Play, laugh and get everyone together.', light: '#BE185D', dark: '#F472B6', wash: '#FBCFE8', shapes: ['CIRCLE', 'DROP', 'PETAL'], colors: ['#EC4899', '#22C55E', '#3B82F6', '#F59E0B'], motion: 'DRIFT' },
  { key: 'christmas', name: 'Christmas', type: 'CHRISTMAS', greeting: 'Merry Christmas from Duncit', popup: 'Spend it with good people and good food.', light: '#B91C1C', dark: '#F87171', wash: '#DCFCE7', shapes: ['SNOWFLAKE', 'STAR', 'BELL'], colors: ['#FFFFFF', '#DC2626', '#16A34A'], motion: 'FALL', garland: 'STRING_LIGHTS' },
  { key: 'new_year', name: 'New Year', type: 'NEW_YEAR', greeting: 'Happy New Year from Duncit', popup: 'A new year of plans that happen.', light: '#6D28D9', dark: '#C4B5FD', wash: '#EDE9FE', shapes: ['STAR', 'SPARK', 'CONFETTI'], colors: ['#F59E0B', '#8B5CF6', '#EC4899'], motion: 'FALL', garland: 'STRING_LIGHTS' },
  { key: 'independence_day', name: 'Independence Day', type: 'INDEPENDENCE_DAY', greeting: 'Happy Independence Day', popup: 'Celebrate it together.', light: '#C2410C', dark: '#FB923C', wash: '#FFEDD5', shapes: ['CHAKRA', 'KITE', 'CIRCLE'], colors: ['#F97316', '#FFFFFF', '#16A34A'], motion: 'RISE', garland: 'BUNTING' },
  { key: 'republic_day', name: 'Republic Day', type: 'REPUBLIC_DAY', greeting: 'Happy Republic Day', popup: 'Celebrate it together.', light: '#15803D', dark: '#4ADE80', wash: '#DCFCE7', shapes: ['CHAKRA', 'CIRCLE'], colors: ['#F97316', '#FFFFFF', '#16A34A'], motion: 'DRIFT', garland: 'BUNTING' },
  { key: 'valentines_day', name: 'Valentine’s Day', type: 'VALENTINES_DAY', greeting: 'Happy Valentine’s Day', popup: 'Bring somebody along.', light: '#BE123C', dark: '#FB7185', wash: '#FFE4E6', shapes: ['HEART', 'PETAL'], colors: ['#F43F5E', '#FDA4AF'], motion: 'RISE' },
  { key: 'raksha_bandhan', name: 'Raksha Bandhan', type: 'RAKSHA_BANDHAN', greeting: 'Happy Raksha Bandhan', popup: 'A day for the ones who grew up with you.', light: '#A21CAF', dark: '#E879F9', wash: '#FAE8FF', shapes: ['RING', 'PETAL', 'MARIGOLD'], colors: ['#D946EF', '#F59E0B'], motion: 'DRIFT', garland: 'MARIGOLD' },
  { key: 'eid', name: 'Eid', type: 'EID', greeting: 'Eid Mubarak from Duncit', popup: 'May it be full of family, friends and food.', light: '#047857', dark: '#34D399', wash: '#D1FAE5', shapes: ['MOON', 'STAR', 'LANTERN'], colors: ['#10B981', '#FBBF24'], motion: 'TWINKLE', garland: 'STRING_LIGHTS' },
  { key: 'navratri', name: 'Navratri', type: 'NAVRATRI', greeting: 'Happy Navratri from Duncit', popup: 'Nine nights of dance and people.', light: '#B91C1C', dark: '#FB923C', wash: '#FEE2E2', shapes: ['DIYA', 'PETAL', 'RING'], colors: ['#DC2626', '#F59E0B', '#16A34A'], motion: 'DRIFT', garland: 'MARIGOLD' },
  { key: 'friendship_day', name: 'Friendship Day', type: 'FRIENDSHIP_DAY', greeting: 'Happy Friendship Day', popup: 'Make a plan with the people you keep meaning to meet.', light: '#0369A1', dark: '#38BDF8', wash: '#E0F2FE', shapes: ['HEART', 'RING', 'BALLOON'], colors: ['#0EA5E9', '#F59E0B', '#EC4899'], motion: 'RISE', garland: 'BUNTING' },
  { key: 'duncit_anniversary', name: 'Duncit Anniversary', type: 'DUNCIT_ANNIVERSARY', greeting: 'It is our birthday', popup: 'Thank you for every pod you came to.', light: '#C4262A', dark: '#FF7A7A', wash: '#FFE5E5', shapes: ['BALLOON', 'CONFETTI', 'GIFT'], colors: ['#F82C2E', '#FFD166', '#5865F2'], motion: 'RISE', garland: 'BUNTING' },
  { key: 'city_celebration', name: 'City celebration', type: 'CITY_CELEBRATION', greeting: 'Celebrating our city', popup: 'See what is on where you live.', light: '#1D4ED8', dark: '#60A5FA', wash: '#DBEAFE', shapes: ['STAR', 'KITE'], colors: ['#2563EB', '#F59E0B'], motion: 'DRIFT', garland: 'BUNTING' },
  { key: 'local_festival', name: 'Local festival', type: 'LOCAL_FESTIVAL', greeting: 'Happy festival from Duncit', popup: 'Meet people who celebrate it too.', light: '#A16207', dark: '#FACC15', wash: '#FEF9C3', shapes: ['MARIGOLD', 'LANTERN'], colors: ['#EAB308', '#DC2626'], motion: 'DRIFT', garland: 'MARIGOLD' },
];

export const OCCASION_TEMPLATES: readonly OccasionTemplate[] = LOOKS.map((look) => ({
  key: look.key,
  name: look.name,
  description: `A greeting, colours and decorations for ${look.name}. The moving pieces and the popup are there, switched off.`,
  occasion_type: look.type,
  components: componentsOf(look),
}));

export const occasionTemplate = (key: string): OccasionTemplate | null => OCCASION_TEMPLATES.find((template) => template.key === key) ?? null;
