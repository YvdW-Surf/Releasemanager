import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import {
  type DatabaseConnection,
  IN_MEMORY,
  openDatabase,
} from "../db/client.ts";
import { TEST_TEMPLATES, testConfig } from "../test-support/config.ts";

const config = testConfig();

describe("GET /api/health", () => {
  let database: DatabaseConnection;

  afterEach(() => {
    if (database.sqlite.open) {
      database.close();
    }
  });

  it("returns 200 when the database answers", async () => {
    database = openDatabase(IN_MEMORY);
    const app = await buildApp({
      config,
      database,
      templates: TEST_TEMPLATES,
      logger: false,
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("returns 503 when the database is unavailable", async () => {
    database = openDatabase(IN_MEMORY);
    const app = await buildApp({
      config,
      database,
      templates: TEST_TEMPLATES,
      logger: false,
    });
    database.close();

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      status: "error",
      reason: "database unavailable",
    });
  });
});
