import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { detail, loggedInApi } from "../test-support/fake-api.ts";
import { renderApp } from "../test-support/render.tsx";

const GITHUB_RELEASES = [
  {
    tag: "8.6.0-rc1",
    name: "8.6.0-rc1",
    prerelease: true,
    publishedAt: "2026-12-08T10:00:00Z",
    url: "https://github.com/OpenConext/OpenConext-myconext/releases/tag/8.6.0-rc1",
  },
  {
    tag: "8.5.7",
    name: "Bugfix release",
    prerelease: false,
    publishedAt: "2026-12-07T10:00:00Z",
    url: "https://github.com/OpenConext/OpenConext-myconext/releases/tag/8.5.7",
  },
];

function api() {
  return loggedInApi()
    .on("GET", "/api/github/myconext/releases", { body: GITHUB_RELEASES })
    .on("GET", "/api/github/myconext/releases/8.5.7", {
      body: {
        tag: "8.5.7",
        name: "Bugfix release",
        notes: "## Fixed\n\n- the login page",
        url: "https://github.com/OpenConext/OpenConext-myconext/releases/tag/8.5.7",
      },
    });
}

describe("new release", () => {
  it("fills version and changes from GitHub and creates the release", async () => {
    const fake = api().on("POST", "/api/releases", {
      status: 201,
      body: detail({ id: 31, version: "8.5.7" }),
    });
    fake.on("GET", "/api/releases/31", { body: detail({ id: 31 }) });
    const { user, router } = renderApp("/releases/new", fake);

    await user.selectOptions(
      await screen.findByLabelText("Application"),
      "OpenConext myconext",
    );
    const picker = await screen.findByLabelText("Pick a GitHub release");
    expect(
      screen.getByRole("option", { name: "8.6.0-rc1 (pre-release)" }),
    ).toBeTruthy();
    await user.selectOptions(picker, "8.5.7");

    expect(screen.getByLabelText<HTMLInputElement>("Version").value).toBe(
      "8.5.7",
    );
    expect(await screen.findByRole("heading", { name: "Fixed" })).toBeTruthy();

    await user.type(screen.getByLabelText("Release number"), "42");
    await user.click(screen.getByRole("button", { name: "Create release" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/releases/31");
    });
    const post = fake.calls("POST", "/api/releases")[0];
    expect(post?.headers["x-csrf-token"]).toBe("csrf-token-1");
    expect(post?.body).toEqual({
      application: "myconext",
      releaseType: "app",
      releaseNr: 42,
      version: "8.5.7",
      previousVersion: null,
      description: null,
      changes: "## Fixed\n\n- the login page",
      // The creator is the default responsible person; tags are left to the API default.
      responsible: "user-1",
    });
  });

  it("shows field errors before sending", async () => {
    const fake = api();
    const { user } = renderApp("/releases/new", fake);

    await user.click(
      await screen.findByRole("button", { name: "Create release" }),
    );

    expect(screen.getByText("Choose an application.")).toBeTruthy();
    expect(
      screen.getByText("Enter a whole number greater than 0."),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Release number").getAttribute("aria-invalid"),
    ).toBe("true");
    expect(fake.calls("POST", "/api/releases")).toHaveLength(0);
  });

  it("shows a duplicate release number on the field", async () => {
    const fake = api().on("POST", "/api/releases", {
      status: 409,
      body: {
        error: "conflict",
        message: "Release number 42 already exists for this application",
        field: "releaseNr",
      },
    });
    const { user } = renderApp("/releases/new", fake);

    await user.selectOptions(
      await screen.findByLabelText("Application"),
      "OpenConext myconext",
    );
    await user.type(screen.getByLabelText("Release number"), "42");
    await user.type(screen.getByLabelText("Version"), "8.5.7");
    await user.click(screen.getByRole("button", { name: "Create release" }));

    expect(
      await screen.findByText(
        "Release number 42 already exists for this application",
      ),
    ).toBeTruthy();
  });

  it("lets the user type the version when GitHub is unavailable", async () => {
    const fake = loggedInApi().on("GET", "/api/github/myconext/releases", {
      status: 503,
      body: {
        error: "github_rate_limited",
        message: "GitHub's rate limit has been reached; try again later",
      },
    });
    const { user } = renderApp("/releases/new", fake);

    await user.selectOptions(
      await screen.findByLabelText("Application"),
      "OpenConext myconext",
    );

    expect(
      (await screen.findByText(/GitHub releases could not be loaded/))
        .textContent,
    ).toContain("rate limit");
    expect(screen.getByLabelText("Version")).toBeTruthy();
  });

  it("does not overwrite changes the user typed", async () => {
    const { user } = renderApp("/releases/new", api());

    await user.selectOptions(
      await screen.findByLabelText("Application"),
      "OpenConext myconext",
    );
    await user.click(screen.getByRole("button", { name: "Edit Changes" }));
    await user.type(screen.getByLabelText("Changes"), "My own notes");
    await user.selectOptions(
      await screen.findByLabelText("Pick a GitHub release"),
      "8.5.7",
    );

    await user.click(
      await screen.findByRole("button", {
        name: "Replace with the GitHub notes",
      }),
    );
    expect(screen.getByLabelText<HTMLTextAreaElement>("Changes").value).toBe(
      "## Fixed\n\n- the login page",
    );
  });
});
