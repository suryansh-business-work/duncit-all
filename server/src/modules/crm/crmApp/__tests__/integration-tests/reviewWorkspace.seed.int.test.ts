import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { REVIEW_DATABASE, REVIEW_ENV, seedReviewWorkspace } from '../../reviewWorkspace.seed';

jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

/** The sample data goes into the review server's own database and no other. */

const appEnv = process.env.APP_ENV;
let mongo: MongoMemoryServer;

const open = async (dbName: string) => {
  await mongoose.disconnect();
  await mongoose.connect(mongo.getUri(), { dbName });
  await Promise.all([VenueLeadModel.deleteMany({}), HostLeadModel.deleteMany({})]);
};
const leads = async () => (await VenueLeadModel.countDocuments()) + (await HostLeadModel.countDocuments());

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
});
afterAll(async () => {
  if (appEnv === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = appEnv;
  await mongoose.disconnect();
  await mongo.stop();
});

it.each([
  ['production', 'test'],
  ['staging', 'duncit-staging'],
  [REVIEW_ENV, 'test'],
  ['production', REVIEW_DATABASE],
  [undefined, REVIEW_DATABASE],
])('writes nothing with APP_ENV %s on the database %s', async (env, database) => {
  if (env === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = env;
  await open(database);
  await expect(seedReviewWorkspace()).resolves.toBe(0);
  expect(await leads()).toBe(0);
});

it('fills an empty review server once, with people and numbers that are not real', async () => {
  process.env.APP_ENV = REVIEW_ENV;
  await open(REVIEW_DATABASE);
  await expect(seedReviewWorkspace()).resolves.toBe(6);
  expect(await leads()).toBe(6);
  const all = [...(await VenueLeadModel.find().lean()), ...(await HostLeadModel.find().lean())];
  for (const contact of all.flatMap((lead) => lead.contacts)) {
    expect(contact.mobile_number.slice(0, 10)).toBe('+120255501');
    expect(contact.mobile_number).toHaveLength(12);
    expect(contact.email.endsWith('@example.com')).toBe(true);
  }
  await expect(seedReviewWorkspace()).resolves.toBe(0);
  expect(await leads()).toBe(6);
});

it('leaves a review server alone once it holds any lead', async () => {
  process.env.APP_ENV = REVIEW_ENV;
  await open(REVIEW_DATABASE);
  await HostLeadModel.create({ host_name: 'Made by a reviewer' });
  await expect(seedReviewWorkspace()).resolves.toBe(0);
  expect(await leads()).toBe(1);
});
