import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';

/**
 * The sample leads of the review server — the separate stack app store
 * reviewers sign in to (deploy/docker-compose.review.yml). Nobody here is real:
 * the numbers are from the range kept for fiction and the addresses from the
 * domain kept for examples, so a call or an email reaches no one.
 */
export const REVIEW_ENV = 'review';
export const REVIEW_DATABASE = 'duncit-review';

const contact = (name: string, line: number) => ({
  name,
  role: 'Manager',
  mobile_number: `+120255501${String(line).padStart(2, '0')}`,
  email: `sample${line}@example.com`,
});

const VENUES = [
  { venue_name: 'Sample Courtyard Cafe', city: 'Sampleville', full_address: '1 Example Street', capacity_min: 10, capacity_max: 40, lead_status: 'New', priority: 'High', contacts: [contact('Alex Sample', 1)] },
  { venue_name: 'Sample Rooftop Studio', city: 'Sampleville', full_address: '2 Example Street', capacity_min: 20, capacity_max: 80, lead_status: 'New', priority: 'Medium', contacts: [contact('Sam Sample', 2)] },
  { venue_name: 'Sample Garden Hall', city: 'Exampleton', full_address: '3 Example Street', capacity_min: 30, capacity_max: 120, lead_status: 'New', priority: 'Low', contacts: [contact('Robin Sample', 3)] },
];

const HOSTS = [
  { host_name: 'Sample Pottery Club', city: 'Sampleville', lead_status: 'New', priority: 'High', contacts: [contact('Charlie Sample', 4)] },
  { host_name: 'Sample Book Circle', city: 'Sampleville', lead_status: 'New', priority: 'Medium', contacts: [contact('Jamie Sample', 5)] },
  { host_name: 'Sample Run Group', city: 'Exampleton', lead_status: 'New', priority: 'Low', contacts: [contact('Taylor Sample', 6)] },
];

/**
 * Both must say so: the environment and the database that is really open. One
 * of them alone could be a mistake on a server that holds somebody's data.
 */
export const isReviewServer = (): boolean =>
  process.env.APP_ENV === REVIEW_ENV && mongoose.connection.name === REVIEW_DATABASE;

/** Fills an empty review server once; does nothing anywhere else. Says how many leads it made. */
export async function seedReviewWorkspace(): Promise<number> {
  if (!isReviewServer()) return 0;
  const [venues, hosts] = await Promise.all([VenueLeadModel.estimatedDocumentCount(), HostLeadModel.estimatedDocumentCount()]);
  if (venues + hosts > 0) return 0;
  const made = [...(await VenueLeadModel.create(VENUES)), ...(await HostLeadModel.create(HOSTS))].length;
  logs.server.info('crm', 'seedReviewWorkspace', { made });
  return made;
}
