/** Applies pending SQL migrations from ./drizzle. Run before each deploy: node dist/migrate.js */
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./index";

const migrationsFolder = process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), "drizzle");

migrate(db, { migrationsFolder })
  .then(() => {
    console.log("Migrations applied from", migrationsFolder);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
