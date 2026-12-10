import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { loggedInApi, loggedOutApi, summary } from "./test-support/fake-api.ts";
import { renderApp } from "./test-support/render.tsx";

describe("public view (logged out)", () => {
  it("lists releases with production date and changes, and offers a login", async () => {
    const api = loggedOutApi().on("GET", "/api/public/releases", {
      body: [
        {
          id: 1,
          applicationLabel: "OpenConext myconext",
          productionDate: "2026-12-16",
          changes: "- fixed <b>login</b>",
        },
      ],
    });
    renderApp("/", api);

    expect(await screen.findByText("OpenConext myconext")).toBeTruthy();
    expect(screen.getByText("Wed, 16 Dec 2026")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Log in" }).getAttribute("href"),
    ).toBe("/api/auth/login");
    // Raw HTML in markdown is dropped, not rendered.
    expect(document.querySelector("b")).toBeNull();
    expect(screen.queryByRole("link", { name: "New release" })).toBeNull();
  });

  it("shows an empty state", async () => {
    renderApp(
      "/",
      loggedOutApi().on("GET", "/api/public/releases", { body: [] }),
    );
    expect(
      await screen.findByText("No releases with a production date yet."),
    ).toBeTruthy();
  });

  it("shows an error with retry when the list fails", async () => {
    let fail = true;
    const api = loggedOutApi().on("GET", "/api/public/releases", () =>
      fail
        ? { status: 429 }
        : {
            body: [
              {
                id: 1,
                applicationLabel: "OpenConext invite",
                productionDate: "2026-12-16",
                changes: null,
              },
            ],
          },
    );
    const { user } = renderApp("/", api);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Too many requests");
    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("OpenConext invite")).toBeTruthy();
  });

  it("explains a failed login", async () => {
    renderApp(
      "/?login=failed",
      loggedOutApi().on("GET", "/api/public/releases", { body: [] }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Logging in failed",
    );
  });

  it("treats a response that does not match the schema as an error", async () => {
    renderApp(
      "/",
      loggedOutApi().on("GET", "/api/public/releases", {
        body: [{ id: "one" }],
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "unexpected response",
    );
  });
});

describe("overview (logged in)", () => {
  it("shows status, progress, warnings and the responsible person", async () => {
    const api = loggedInApi().on("GET", "/api/releases", {
      body: [
        summary({
          behind: true,
          overlapDates: ["2026-12-16"],
          status: "prodrood",
        }),
        summary({
          id: 13,
          releaseNr: 7,
          version: "1.2.6",
          application: "invite",
          status: null,
          progress: null,
          productionDate: null,
          responsible: null,
          description: null,
        }),
      ],
    });
    renderApp("/", api);

    const link = await screen.findByRole("link", {
      name: "OpenConext myconext 8.5.6",
    });
    expect(link.getAttribute("href")).toBe("/releases/12");
    const row = link.closest("tr");
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText("Behind schedule")).toBeTruthy();
    expect(
      cells.getByText("Overlaps with another release on Wed, 16 Dec 2026"),
    ).toBeTruthy();
    const badge = cells.getByText("Prod rood");
    expect(badge.style.backgroundColor).toBe("rgb(220, 38, 38)");
    expect(cells.getByRole("progressbar").getAttribute("value")).toBe("0.5");
    expect(cells.getByText("Grace Hopper")).toBeTruthy();
    // The display name, not the sub, in the header.
    expect(
      within(screen.getByRole("navigation", { name: "Account" })).getByText(
        "Ada Lovelace",
      ),
    ).toBeTruthy();

    const second = screen
      .getByRole("link", { name: "OpenConext invite 1.2.6" })
      .closest("tr") as HTMLElement;
    expect(within(second).getByText("n/a")).toBeTruthy();
    expect(within(second).getByText("Not started")).toBeTruthy();
    expect(within(second).getByText("Not planned")).toBeTruthy();
  });

  it("keeps filters and sort in the URL and sends them to the API", async () => {
    const api = loggedInApi().on("GET", "/api/releases", { body: [] });
    const { user, router } = renderApp("/?responsible=mine&sort=status", api);

    expect(
      await screen.findByText("No releases match these filters."),
    ).toBeTruthy();
    const first = api.calls("GET", "/api/releases")[0];
    expect(first?.search.get("responsible")).toBe("mine");
    expect(first?.search.get("sort")).toBe("status");

    await user.selectOptions(
      screen.getByLabelText("Application"),
      "OpenConext invite",
    );
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        "?responsible=mine&application=invite&sort=status",
      );
    });
    await waitFor(() => {
      expect(
        api.calls("GET", "/api/releases").at(-1)?.search.get("application"),
      ).toBe("invite");
    });
  });

  it("shows an empty state without filters", async () => {
    renderApp("/", loggedInApi().on("GET", "/api/releases", { body: [] }));
    expect(await screen.findByText(/No releases yet/)).toBeTruthy();
  });

  it("returns to the public view on a 401", async () => {
    const api = loggedInApi()
      .on("GET", "/api/releases", {
        status: 401,
        body: { error: "unauthorized" },
      })
      .on("GET", "/api/public/releases", { body: [] });
    renderApp("/", api);

    expect(
      await screen.findByText("No releases with a production date yet."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
  });

  it("logs out with the CSRF token", async () => {
    const api = loggedInApi()
      .on("GET", "/api/releases", { body: [] })
      .on("POST", "/api/auth/logout", { status: 204 })
      .on("GET", "/api/public/releases", { body: [] });
    const { user } = renderApp("/", api);

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("link", { name: "Log in" })).toBeTruthy();
    const logout = api.calls("POST", "/api/auth/logout")[0];
    expect(logout?.headers["x-csrf-token"]).toBe("csrf-token-1");
    expect(logout?.headers["content-type"]).toBeUndefined();
  });
});

describe("routing and layout", () => {
  it("shows a not-found page for unknown paths", async () => {
    renderApp("/nope", loggedOutApi());
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeTruthy();
  });

  it("asks to log in on a deep link without a session", async () => {
    renderApp("/releases/12", loggedOutApi());
    expect(
      await screen.findByRole("heading", { name: "Log in to continue" }),
    ).toBeTruthy();
  });

  it("cycles the theme and stores the choice", async () => {
    const { user } = renderApp(
      "/",
      loggedOutApi().on("GET", "/api/public/releases", { body: [] }),
    );
    const button = await screen.findByRole("button", { name: /Colour theme/ });

    await user.click(button);
    expect(document.documentElement.dataset.theme).toBe("light");
    await user.click(button);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem("releasecalendar.theme")).toBe("dark");
    await user.click(button);
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
