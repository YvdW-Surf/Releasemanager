import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App.tsx";

// Smoke test: proves that Vitest, jsdom and React Testing Library work together.
describe("App", () => {
  it("renders the main heading", () => {
    render(<App />);

    const heading = screen.getByRole("heading", { level: 1 });

    expect(heading.textContent).toBe("Hello World");
  });
});
