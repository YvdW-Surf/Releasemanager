import type {
  ReleaseDetail,
  ReleaseEnvironment,
} from "@releasecalendar/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { detail, loggedInApi } from "../test-support/fake-api.ts";
import { renderApp } from "../test-support/render.tsx";

function api(release: ReleaseDetail = detail()) {
  return loggedInApi()
    .on("GET", "/api/releases/12", { body: release })
    .on("GET", "/api/releases", { body: [] });
}

/**
 * A fake API that keeps the release's environment rows, so the refetch after an auto-save
 * returns what was saved. `gate`, when set, holds PATCH responses until it resolves.
 */
function statefulApi() {
  const state = {
    release: detail(),
    gate: undefined as Promise<void> | undefined,
  };
  const rowId = (path: string): number => Number(path.split("/").at(-1));
  const fake = loggedInApi()
    .on("GET", "/api/releases/12", () => ({ body: state.release }))
    .on("GET", "/api/releases", { body: [] });
  for (const id of [1, 2, 3, 4]) {
    fake
      .on(
        "PATCH",
        `/api/releases/12/environments/${String(id)}`,
        async (request) => {
          await state.gate;
          const change = request.body as Partial<ReleaseEnvironment>;
          state.release = {
            ...state.release,
            environments: state.release.environments.map((row) =>
              row.id === rowId(request.path) ? { ...row, ...change } : row,
            ),
          };
          return {
            body: state.release.environments.find(
              (row) => row.id === rowId(request.path),
            ),
          };
        },
      )
      .on(
        "DELETE",
        `/api/releases/12/environments/${String(id)}`,
        (request) => {
          state.release = {
            ...state.release,
            environments: state.release.environments.filter(
              (row) => row.id !== rowId(request.path),
            ),
          };
          return { status: 204 };
        },
      );
  }
  fake.on("POST", "/api/releases/12/environments", () => {
    const row: ReleaseEnvironment = {
      id: 9,
      environment: "test",
      plannedDate: null,
      installed: false,
      sortOrder: state.release.environments.length,
    };
    state.release = {
      ...state.release,
      environments: [...state.release.environments, row],
    };
    return { status: 201, body: row };
  });
  return { fake, state };
}

describe("release detail", () => {
  it("shows the sections in order, with markdown and copyable code", async () => {
    renderApp("/releases/12", api());

    // Only the numbered section headings: markdown content has headings of its own.
    const headings = (await screen.findAllByRole("heading", { level: 2 }))
      .map((heading) => heading.textContent)
      .filter((text) => /^\d\./.test(text));
    expect(headings).toEqual([
      "1. Release details",
      "2. Planned dates",
      "3. Context",
      "4. Deployment",
      "5. Rollback information",
    ]);
    expect(screen.getByRole("heading", { name: "Fixes" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy code" })).toBeTruthy();
    expect(screen.getByText("make deploy")).toBeTruthy();
  });

  it("saves edited fields with the updatedAt the edit started from", async () => {
    const fake = api();
    fake.on("PUT", "/api/releases/12", {
      body: detail({
        description: "Changed",
        updatedAt: "2026-12-10T08:00:00.000Z",
      }),
    });
    const { user } = renderApp("/releases/12", fake);

    const description = await screen.findByLabelText("Description");
    await user.clear(description);
    await user.type(description, "Changed");
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("All changes saved")).toBeTruthy();
    const put = fake.calls("PUT", "/api/releases/12")[0];
    expect(put?.headers["x-csrf-token"]).toBe("csrf-token-1");
    expect(put?.body).toMatchObject({
      description: "Changed",
      updatedAt: "2026-12-01T10:00:00.000Z",
      releaseNr: 41,
      deploymentSteps: "1. Deploy\n\n```sh\nmake deploy\n```",
    });
  });

  it("explains a conflict and reloads the latest version", async () => {
    let current = detail();
    const fake = loggedInApi()
      .on("GET", "/api/releases/12", () => ({ body: current }))
      .on("PUT", "/api/releases/12", {
        status: 409,
        body: {
          error: "conflict",
          message: "The release was changed by someone else",
        },
      });
    const { user } = renderApp("/releases/12", fake);

    const description = await screen.findByLabelText("Description");
    await user.type(description, " and more");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByText(/Someone else changed this release/);
    current = detail({
      description: "Their version",
      updatedAt: "2026-12-10T09:00:00.000Z",
    });
    await user.click(within(alert).getByRole("button", { name: "Reload" }));

    await waitFor(() => {
      expect(
        screen.getByLabelText<HTMLTextAreaElement>("Description").value,
      ).toBe("Their version");
    });
    expect(screen.queryByText(/Someone else changed this release/)).toBeNull();
  });

  it("auto-saves a checkbox optimistically", async () => {
    const { fake, state } = statefulApi();
    let release = (): void => undefined;
    state.gate = new Promise((resolve) => {
      release = resolve;
    });
    const { user } = renderApp("/releases/12", fake);

    const checkbox = await screen.findByRole("checkbox", {
      name: /Installed on Prod blauw/,
    });
    await user.click(checkbox);

    // Checked, with status and progress recomputed, while the API has not answered yet.
    await waitFor(() => {
      expect((checkbox as HTMLInputElement).checked).toBe(true);
    });
    expect(screen.getByRole("progressbar").getAttribute("value")).toBe("0.75");
    expect(screen.getAllByText("Prod blauw").length).toBeGreaterThan(1);
    release();

    await waitFor(() => {
      expect(
        fake.calls("PATCH", "/api/releases/12/environments/3")[0]?.body,
      ).toEqual({ installed: true });
    });
    expect((checkbox as HTMLInputElement).checked).toBe(true);
  });

  it("rolls a failed auto-save back and offers a retry", async () => {
    let fail = true;
    const fake = api().on("PATCH", "/api/releases/12/environments/3", () =>
      fail
        ? {
            status: 500,
            body: { error: "internal", message: "Internal server error" },
          }
        : {
            body: {
              id: 3,
              environment: "prodblauw",
              plannedDate: "2026-12-16",
              installed: true,
              sortOrder: 2,
            },
          },
    );
    const { user } = renderApp("/releases/12", fake);

    const checkbox = await screen.findByRole("checkbox", {
      name: /Installed on Prod blauw/,
    });
    await user.click(checkbox);

    const toast = await screen.findByText(/Prod blauw was not saved/);
    await waitFor(() => {
      expect((checkbox as HTMLInputElement).checked).toBe(false);
    });
    fail = false;
    await user.click(
      within(toast.parentElement as HTMLElement).getByRole("button", {
        name: "Retry",
      }),
    );
    await waitFor(() => {
      expect(
        fake.calls("PATCH", "/api/releases/12/environments/3"),
      ).toHaveLength(2);
    });
  });

  it("saves a planned date when the field is left", async () => {
    const fake = api().on("PATCH", "/api/releases/12/environments/1", {
      body: {
        id: 1,
        environment: "test",
        plannedDate: "2026-12-03",
        installed: true,
        sortOrder: 0,
      },
    });
    const { user } = renderApp("/releases/12", fake);

    const date = await screen.findByLabelText("Planned date for Test");
    await user.clear(date);
    await user.type(date, "2026-12-03");
    expect(fake.calls("PATCH", "/api/releases/12/environments/1")).toHaveLength(
      0,
    );
    await user.tab();

    await waitFor(() => {
      expect(
        fake.calls("PATCH", "/api/releases/12/environments/1")[0]?.body,
      ).toEqual({ plannedDate: "2026-12-03" });
    });
  });

  it("removes an environment after confirmation and adds one back", async () => {
    const { fake } = statefulApi();
    const { user } = renderApp("/releases/12", fake);

    await user.click(
      await screen.findByRole("button", { name: "Remove Test" }),
    );
    expect(
      fake.calls("DELETE", "/api/releases/12/environments/1"),
    ).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() => {
      expect(screen.queryByLabelText("Planned date for Test")).toBeNull();
    });
    expect(
      fake.calls("DELETE", "/api/releases/12/environments/1")[0]?.headers[
        "content-type"
      ],
    ).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByLabelText("Planned date for Test")).toBeTruthy();
    expect(
      fake.calls("POST", "/api/releases/12/environments")[0]?.body,
    ).toEqual({
      environment: "test",
    });
  });

  it("deletes the release after confirmation", async () => {
    const fake = api().on("DELETE", "/api/releases/12", { status: 204 });
    const { user, router } = renderApp("/releases/12", fake);

    await user.click(
      await screen.findByRole("button", { name: "Delete release" }),
    );
    expect(fake.calls("DELETE", "/api/releases/12")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("asks before leaving with unsaved changes", async () => {
    const { user, router } = renderApp("/releases/12", api());

    await user.type(await screen.findByLabelText("Description"), "!");
    await user.click(screen.getByRole("link", { name: "ReleaseCalendar" }));

    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Stay" }));
    expect(router.state.location.pathname).toBe("/releases/12");

    await user.click(screen.getByRole("link", { name: "ReleaseCalendar" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Leave",
      }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("shows not found for a missing release", async () => {
    renderApp(
      "/releases/99",
      loggedInApi().on("GET", "/api/releases/99", {
        status: 404,
        body: { error: "not_found", message: "Release 99 not found" },
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Release not found" }),
    ).toBeTruthy();
  });
});
