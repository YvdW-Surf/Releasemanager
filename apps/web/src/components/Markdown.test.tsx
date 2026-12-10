import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown } from "./Markdown.tsx";

afterEach(cleanup);

// Release notes from GitHub and user text are untrusted (security.md).
describe("Markdown", () => {
  it("renders GitHub-flavoured markdown", () => {
    render(
      <Markdown source={"| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done"} />,
    );
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("checkbox")).toBeTruthy();
  });

  it("does not render raw HTML or script URLs", () => {
    const { container } = render(
      <Markdown
        source={
          '<img src=x onerror="alert(1)"><script>alert(2)</script>\n\n[click](javascript:alert(3)) <a href="https://evil.example">x</a>'
        }
      />,
    );
    expect(container.querySelector("img, script")).toBeNull();
    // The unsafe URL is removed (React then leaves the empty href out).
    const link = screen.getByText("click").closest("a");
    expect(link?.getAttribute("href") ?? "").toBe("");
    expect(container.innerHTML).not.toContain("javascript:");
    expect(
      container.querySelector('a[href="https://evil.example"]'),
    ).toBeNull();
  });

  it("opens links in a new tab without opener access", () => {
    render(<Markdown source="[docs](https://example.org)" />);
    const link = screen.getByRole("link", { name: "docs" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("copies a code block to the clipboard", async () => {
    const user = userEvent.setup();
    render(<Markdown source={"```sh\nmake deploy\n```"} />);

    await user.click(screen.getByRole("button", { name: "Copy code" }));

    expect(await navigator.clipboard.readText()).toBe("make deploy\n");
    expect(screen.getByRole("status").textContent).toBe("Copied");
  });
});
