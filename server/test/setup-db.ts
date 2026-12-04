import mongoose from 'mongoose';

// Connects to the shared in-memory MongoDB started in global-setup. Collections
// are wiped after every test (isolation + "delete any data created by tests").
beforeAll(async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGO_URI as string);
  }
  // Every model the suite loaded builds its collection and indexes on connect. On a fresh
  // database that is seconds of work, so it is waited for here, inside this hook's minute:
  // otherwise a hook or test that touches a model first (its init(), or an insert racing a
  // unique index not built yet) pays for it and times out at 5 s. allSettled keeps an index
  // error where it was before: on the model, for the test that relies on it.
  await Promise.allSettled(mongoose.modelNames().map((name) => mongoose.model(name).init()));
}, 60_000);

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
});
