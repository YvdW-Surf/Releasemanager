import { describe, expect, it } from "vitest";
import type { EnvironmentConfig, ReleaseEnvironment } from "./schemas.ts";
import {
  findOverlaps,
  getProductionDate,
  getProgress,
  getStatus,
  isBehind,
  isComplete,
  toReleaseDate,
} from "./release-status.ts";

// Environments and status order from the specification:
// prodrood > prodblauw > accrood > accblauw > 4eset > test > test2; the load balancer has no rank.
const environments: EnvironmentConfig[] = [
  { key: "test2", label: "Test 2", production: false, rank: 1 },
  { key: "test", label: "Test", production: false, rank: 2 },
  { key: "4eset", label: "4e set", production: false, rank: 3 },
  { key: "accblauw", label: "Acc blauw", production: false, rank: 4 },
  { key: "accrood", label: "Acc rood", production: false, rank: 5 },
  { key: "prodblauw", label: "Prod blauw", production: true, rank: 6 },
  { key: "prodrood", label: "Prod rood", production: true, rank: 7 },
  { key: "loadbalancer 50/50", label: "Loadbalancer 50/50", production: false },
];

let nextId = 1;
function row(
  environment: string,
  options: { installed?: boolean; plannedDate?: string | null } = {},
): ReleaseEnvironment {
  const id = nextId++;
  return {
    id,
    environment,
    installed: options.installed ?? false,
    plannedDate: options.plannedDate ?? null,
    sortOrder: id,
  };
}

describe("toReleaseDate", () => {
  it("uses the Amsterdam date in winter time (UTC+1)", () => {
    expect(toReleaseDate(new Date("2026-12-09T22:59:59Z"))).toBe("2026-12-09");
    expect(toReleaseDate(new Date("2026-12-09T23:00:00Z"))).toBe("2026-12-10");
  });

  it("uses the Amsterdam date in summer time (UTC+2)", () => {
    expect(toReleaseDate(new Date("2026-07-01T21:59:59Z"))).toBe("2026-07-01");
    expect(toReleaseDate(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});

describe("getStatus", () => {
  it("is null when nothing is checked", () => {
    expect(getStatus([row("test"), row("prodrood")], environments)).toBeNull();
  });

  it("is the checked environment with the highest rank, whatever the row order", () => {
    const rows = [
      row("prodblauw", { installed: true }),
      row("test2", { installed: true }),
      row("accrood", { installed: true }),
      row("prodrood"),
    ];
    expect(getStatus(rows, environments)).toBe("prodblauw");
  });

  it("ignores environments without a rank (Q4)", () => {
    expect(
      getStatus([row("loadbalancer 50/50", { installed: true })], environments),
    ).toBeNull();
    expect(
      getStatus(
        [
          row("loadbalancer 50/50", { installed: true }),
          row("test", { installed: true }),
        ],
        environments,
      ),
    ).toBe("test");
  });

  it("ignores environments that are not in the configuration", () => {
    expect(
      getStatus([row("removed-env", { installed: true })], environments),
    ).toBeNull();
  });
});

describe("getProgress", () => {
  it("is null ('n/a') for a release without environments (Q6)", () => {
    expect(getProgress([])).toBeNull();
  });

  it("is checked rows divided by all rows, including unranked ones", () => {
    const rows = [
      row("test", { installed: true }),
      row("accrood", { installed: true }),
      row("loadbalancer 50/50", { installed: true }),
      row("prodblauw"),
    ];
    expect(getProgress(rows)).toBe(0.75);
  });

  it("is 0 when nothing is checked and 1 when everything is", () => {
    expect(getProgress([row("test"), row("prodrood")])).toBe(0);
    expect(getProgress([row("test", { installed: true })])).toBe(1);
  });
});

describe("isBehind", () => {
  const today = "2026-12-09";

  it("is true for an unchecked environment planned before today", () => {
    expect(isBehind([row("test", { plannedDate: "2026-12-08" })], today)).toBe(
      true,
    );
  });

  it("is false for an environment planned today (Q7)", () => {
    expect(isBehind([row("test", { plannedDate: today })], today)).toBe(false);
  });

  it("is false when the overdue environment is checked", () => {
    expect(
      isBehind(
        [row("test", { plannedDate: "2026-11-01", installed: true })],
        today,
      ),
    ).toBe(false);
  });

  it("is false without planned dates", () => {
    expect(isBehind([row("test"), row("prodrood")], today)).toBe(false);
  });

  it("counts environments without a rank too", () => {
    expect(
      isBehind(
        [row("loadbalancer 50/50", { plannedDate: "2026-12-01" })],
        today,
      ),
    ).toBe(true);
  });
});

describe("isComplete", () => {
  it("is true when every production row is checked", () => {
    const rows = [
      row("test"),
      row("prodblauw", { installed: true }),
      row("prodrood", { installed: true }),
    ];
    expect(isComplete(rows, environments)).toBe(true);
  });

  it("is false when one production row is not checked", () => {
    const rows = [row("prodblauw", { installed: true }), row("prodrood")];
    expect(isComplete(rows, environments)).toBe(false);
  });

  it("only counts production rows in the release's own list (Q28)", () => {
    expect(
      isComplete([row("prodblauw", { installed: true })], environments),
    ).toBe(true);
  });

  it("is false for a release without production rows", () => {
    expect(isComplete([row("test", { installed: true })], environments)).toBe(
      false,
    );
    expect(isComplete([], environments)).toBe(false);
  });
});

describe("getProductionDate", () => {
  it("is the later of the production planned dates (Q1)", () => {
    const rows = [
      row("prodblauw", { plannedDate: "2026-12-15" }),
      row("prodrood", { plannedDate: "2026-12-17" }),
      row("test", { plannedDate: "2026-12-30" }),
    ];
    expect(getProductionDate(rows, environments)).toBe("2026-12-17");
  });

  it("is null until every production row has a planned date (Q1)", () => {
    const rows = [
      row("prodblauw", { plannedDate: "2026-12-15" }),
      row("prodrood"),
    ];
    expect(getProductionDate(rows, environments)).toBeNull();
  });

  it("only counts production rows in the release's own list (Q28)", () => {
    expect(
      getProductionDate(
        [row("prodblauw", { plannedDate: "2026-12-15" })],
        environments,
      ),
    ).toBe("2026-12-15");
  });

  it("is null for a release without production rows", () => {
    expect(
      getProductionDate(
        [row("test", { plannedDate: "2026-12-15" })],
        environments,
      ),
    ).toBeNull();
  });
});

describe("findOverlaps", () => {
  it("flags both releases with a production row on the same date", () => {
    const overlaps = findOverlaps(
      [
        {
          id: 1,
          environments: [row("prodrood", { plannedDate: "2026-12-17" })],
        },
        {
          id: 2,
          environments: [row("prodrood", { plannedDate: "2026-12-17" })],
        },
        {
          id: 3,
          environments: [row("prodrood", { plannedDate: "2026-12-18" })],
        },
      ],
      environments,
    );
    expect(overlaps).toEqual(
      new Map([
        [1, ["2026-12-17"]],
        [2, ["2026-12-17"]],
      ]),
    );
  });

  it("compares different production environments (Q8)", () => {
    const overlaps = findOverlaps(
      [
        {
          id: 1,
          environments: [row("prodblauw", { plannedDate: "2026-12-17" })],
        },
        {
          id: 2,
          environments: [row("prodrood", { plannedDate: "2026-12-17" })],
        },
      ],
      environments,
    );
    expect([...overlaps.keys()]).toEqual([1, 2]);
  });

  it("does not flag two production rows of the same release", () => {
    const overlaps = findOverlaps(
      [
        {
          id: 1,
          environments: [
            row("prodblauw", { plannedDate: "2026-12-17" }),
            row("prodrood", { plannedDate: "2026-12-17" }),
          ],
        },
      ],
      environments,
    );
    expect(overlaps.size).toBe(0);
  });

  it("ignores non-production environments and rows without a date", () => {
    const overlaps = findOverlaps(
      [
        {
          id: 1,
          environments: [
            row("test", { plannedDate: "2026-12-17" }),
            row("prodrood"),
          ],
        },
        {
          id: 2,
          environments: [
            row("test", { plannedDate: "2026-12-17" }),
            row("prodrood"),
          ],
        },
      ],
      environments,
    );
    expect(overlaps.size).toBe(0);
  });

  it("lists every overlapping date per release in ascending order", () => {
    const overlaps = findOverlaps(
      [
        {
          id: 1,
          environments: [
            row("prodblauw", { plannedDate: "2026-12-20" }),
            row("prodrood", { plannedDate: "2026-12-17" }),
          ],
        },
        {
          id: 2,
          environments: [row("prodrood", { plannedDate: "2026-12-20" })],
        },
        {
          id: 3,
          environments: [row("prodblauw", { plannedDate: "2026-12-17" })],
        },
      ],
      environments,
    );
    expect(overlaps.get(1)).toEqual(["2026-12-17", "2026-12-20"]);
    expect(overlaps.get(2)).toEqual(["2026-12-20"]);
    expect(overlaps.get(3)).toEqual(["2026-12-17"]);
  });
});
