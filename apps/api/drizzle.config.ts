import { defineConfig } from "drizzle-kit";

// Used only by `npm run db:generate` to write migrations from src/db/schema.ts.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
