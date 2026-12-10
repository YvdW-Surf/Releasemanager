import { openDatabase } from "../db/client.ts";
import { ReleaseService } from "../services/releases.ts";
import { seedExampleData } from "../services/seed.ts";
import { loadConfigOrExit } from "../startup.ts";

// npm run db:seed: example data in an empty database (specification, "Example Data").
// Development only, so made-up releases never end up in a real database by accident.

if (process.env.NODE_ENV !== "development") {
  console.error(
    "db:seed adds made-up example data and only runs with NODE_ENV=development.",
  );
  process.exit(1);
}

const { config, templates } = await loadConfigOrExit();
const database = openDatabase(config.database.path);
try {
  const now = new Date();
  const result = seedExampleData({
    db: database.db,
    config,
    releases: new ReleaseService({ db: database.db, config, templates }),
    now,
  });
  console.warn(
    result.seeded
      ? `Seeded ${String(result.releases)} example releases.`
      : "The database already has releases; nothing seeded.",
  );
} finally {
  database.close();
}
