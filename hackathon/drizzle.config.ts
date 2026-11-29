import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env.local on its own; `pnpm db:*` scripts load it via --env-file.
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
  verbose: true,
});
