import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Database } from "./index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations(db: Database): Promise<void> {
  const migrationsFolder = path.resolve(__dirname, "../../drizzle");
  await migrate(db, { migrationsFolder });
}
