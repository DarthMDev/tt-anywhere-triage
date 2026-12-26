import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const BooleanStringSchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === "true" || v === "1");

const EnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://triage:triage@localhost:5432/tt_triage"),
  PORT: z.coerce.number().int().positive().default(3001),
  HOST: z.string().min(1).default("0.0.0.0"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  INGEST_API_KEY: z.string().optional().default(""),
  STATIC_DIR: z.string().optional().default(""),
  AUTO_MIGRATE: BooleanStringSchema.default(false),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadConfig(): AppConfig {
  return EnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    PORT: process.env.PORT,
    HOST: process.env.HOST,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    INGEST_API_KEY: process.env.INGEST_API_KEY,
    STATIC_DIR: process.env.STATIC_DIR,
    AUTO_MIGRATE: process.env.AUTO_MIGRATE,
  });
}
