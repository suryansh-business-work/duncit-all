/** The PostgreSQL server for the Tech console: storage, backups, their schedule and whole copies. */
export const postgresAdminTypeDefs = /* GraphQL */ `
  type PostgresStorage {
    "False where this environment has no PostgreSQL yet; everything else is then empty."
    available: Boolean!
    database: String
    version: String
    databaseBytes: Float!
    "All backups together."
    backupsBytes: Float!
    "All copies together."
    copiesBytes: Float!
    diskFreeBytes: Float!
    diskTotalBytes: Float!
  }

  type PostgresTableSize {
    "Schema and table, such as finance.payment."
    name: String!
    "With its indexes."
    sizeBytes: Float!
    "PostgreSQL's own estimate."
    records: Float!
  }
  type PostgresTableSizePage {
    rows: [PostgresTableSize!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  enum PostgresBackupTrigger {
    SCHEDULED
    MANUAL
  }
  type PostgresBackup {
    "The name of its file, by which the other operations know it."
    name: String!
    database: String!
    trigger: PostgresBackupTrigger!
    sizeBytes: Float!
    takenAt: String!
  }
  type PostgresBackupPage {
    rows: [PostgresBackup!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A whole second database on the same server, to try things in. Nothing in the app reads it."
  type PostgresCopy {
    name: String!
    sizeBytes: Float!
    "The database or backup it was made from, and when."
    madeFrom: String
  }
  type PostgresCopyPage {
    rows: [PostgresCopy!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  enum PostgresJobKind {
    BACKUP
    CLONE
  }
  enum PostgresJobStatus {
    RUNNING
    SUCCEEDED
    FAILED
  }
  "A backup or a copy being made, or how the last one ended."
  type PostgresJob {
    id: ID!
    kind: PostgresJobKind!
    "The backup or the copy it makes."
    target: String!
    "The backup a copy is made from. Null for the live database."
    source: String
    status: PostgresJobStatus!
    error: String
    "Null when the schedule started it."
    startedBy: String
    startedAt: String!
    finishedAt: String
  }

  enum PostgresBackupFrequency {
    DAILY
    WEEKLY
  }
  type PostgresBackupSettings {
    enabled: Boolean!
    frequency: PostgresBackupFrequency!
    "24-hour HH:mm in India's time."
    timeOfDay: String!
    "0 = Sunday. Only used when frequency is WEEKLY."
    weekday: Int!
    "How many scheduled backups to keep. One taken by hand is never deleted by the schedule."
    keepLast: Int!
    lastRunAt: String
    "Null when the schedule is off."
    nextRunAt: String
  }
  input PostgresBackupSettingsInput {
    enabled: Boolean!
    frequency: PostgresBackupFrequency!
    timeOfDay: String!
    weekday: Int!
    keepLast: Int!
  }

  input PostgresCloneInput {
    "Small letters, numbers and _. The copy is called copy_ and this."
    name: String!
    "The name of a backup to make it from. Left out: from the live database as it is now."
    backup: String
  }

  type PostgresBackupDownload {
    url: String!
    fileName: String!
    expiresInSeconds: Int!
  }

  extend type Query {
    postgresStorage: PostgresStorage!
    postgresTableSizes(query: TableQueryInput): PostgresTableSizePage!
    postgresBackups(query: TableQueryInput): PostgresBackupPage!
    postgresCopies(query: TableQueryInput): PostgresCopyPage!
    postgresBackupSettings: PostgresBackupSettings!
    "The backup or copy that is being made, or the last one."
    postgresJob: PostgresJob
  }

  extend type Mutation {
    "Starts a backup and answers at once; postgresJob says when it is done."
    runPostgresBackup: PostgresJob!
    savePostgresBackupSettings(input: PostgresBackupSettingsInput!): PostgresBackupSettings!
    deletePostgresBackup(name: String!): PostgresBackup!
    "A link for one backup that works for a few minutes."
    requestPostgresBackupDownload(name: String!): PostgresBackupDownload!
    "Starts a whole copy and answers at once; postgresJob says when it is done. The live database is only read."
    clonePostgresDatabase(input: PostgresCloneInput!): PostgresJob!
    "Deletes a copy. The live database cannot be named here."
    deletePostgresCopy(name: String!): PostgresCopy!
  }
`;
