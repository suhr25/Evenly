import { prisma } from "@/lib/prisma";

/**
 * ONE-TIME EXCEPTION to "migrations are never run automatically" (see
 * DEPLOYMENT.md). Safe to delete, together with its call in
 * src/instrumentation-node.ts, once production has the `User.upiQrKey` column.
 *
 * Why it exists: production's RDS security group only admits the Amplify
 * compute, so the migration below could not be applied from a workstation,
 * and until it is, every query that reads a whole user row (Auth.js does, on
 * sign-in) fails. The deployed server can reach the database, so it applies
 * this one migration itself, on startup, before serving requests.
 *
 * Why it is safe where the build-phase migration DEPLOYMENT.md rules out is
 * not:
 *  - The DDL is idempotent (ADD COLUMN IF NOT EXISTS), so running it twice, or
 *    after someone has run `prisma migrate deploy`, changes nothing.
 *  - It runs under a transaction-scoped advisory lock, so concurrent cold
 *    starts apply it one at a time.
 *  - It records the migration in `_prisma_migrations` with the exact checksum
 *    Prisma computes for the file, so a later `prisma migrate deploy` treats
 *    it as applied instead of failing on an existing column.
 *  - Once both are present, each startup costs a single read-only query.
 */
const MIGRATION_NAME = "20261225000000_add_user_upi_qr";
/** sha256 of prisma/migrations/20261225000000_add_user_upi_qr/migration.sql. */
const MIGRATION_CHECKSUM = "7c04ce027c6f64c55f89aa04cda423c1ea8592c5de94f574774e09fa7c5b7bb2";
/** Arbitrary, fixed key for pg_advisory_xact_lock; only this code uses it. */
const LOCK_KEY = 726_154_202_612;

const TIMEOUT_MS = 15_000;

type State = { hasColumn: boolean; hasHistoryTable: boolean; isRecorded: boolean };

async function readState(): Promise<State> {
  const [row] = await prisma.$queryRaw<
    { has_column: boolean; has_history_table: boolean }[]
  >`
    SELECT
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'User' AND column_name = 'upiQrKey'
      ) AS has_column,
      to_regclass('_prisma_migrations') IS NOT NULL AS has_history_table
  `;

  let isRecorded = false;
  if (row.has_history_table) {
    const [recorded] = await prisma.$queryRaw<{ recorded: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM "_prisma_migrations"
        WHERE migration_name = ${MIGRATION_NAME} AND rolled_back_at IS NULL AND finished_at IS NOT NULL
      ) AS recorded
    `;
    isRecorded = recorded.recorded;
  }

  return { hasColumn: row.has_column, hasHistoryTable: row.has_history_table, isRecorded };
}

/** Returns false when another instance got there first. */
async function apply(): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;

    const [state] = await tx.$queryRaw<{ has_column: boolean; has_history_table: boolean }[]>`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'User' AND column_name = 'upiQrKey'
        ) AS has_column,
        to_regclass('_prisma_migrations') IS NOT NULL AS has_history_table
    `;

    await tx.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "upiQrKey" TEXT`);
    if (!state.has_history_table) return !state.has_column;

    const inserted = await tx.$executeRaw`
      INSERT INTO "_prisma_migrations"
        (id, checksum, migration_name, logs, started_at, finished_at, applied_steps_count)
      SELECT ${crypto.randomUUID()}, ${MIGRATION_CHECKSUM}, ${MIGRATION_NAME}, NULL, now(), now(), 1
      WHERE NOT EXISTS (
        SELECT 1 FROM "_prisma_migrations"
        WHERE migration_name = ${MIGRATION_NAME} AND rolled_back_at IS NULL AND finished_at IS NOT NULL
      )
    `;
    return !state.has_column || inserted > 0;
  });
}

async function run(): Promise<void> {
  const before = await readState();
  const done = before.hasColumn && (before.isRecorded || !before.hasHistoryTable);
  if (done) return;

  if (await apply()) console.info(`[schema-bootstrap] applied ${MIGRATION_NAME}`);
}

/** Never throws and never holds startup for more than TIMEOUT_MS. If it
 * cannot finish, it logs why: the server still starts, and the next cold
 * start tries again. */
export async function ensureUpiQrColumn(): Promise<void> {
  if (!process.env.DATABASE_URL) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), TIMEOUT_MS);
  });

  try {
    const result = await Promise.race([run().then(() => "ok" as const), timeout]);
    if (result === "timeout") {
      console.warn(`[schema-bootstrap] ${MIGRATION_NAME} did not finish within ${TIMEOUT_MS}ms; will retry on next start`);
    }
  } catch (err) {
    console.error(`[schema-bootstrap] could not apply ${MIGRATION_NAME}:`, err);
  } finally {
    clearTimeout(timer);
  }
}
