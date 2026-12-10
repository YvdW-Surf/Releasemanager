import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import "./index.css";
import { App, routes } from "./App.tsx";
import { createQueryClient } from "./api/query-client.ts";
import { applyTheme, readTheme } from "./lib/theme.ts";

// Apply the stored theme before the first render. An inline script in index.html would do
// this earlier, but the CSP allows no inline scripts (SECURITY-ARCHITECTURE).
applyTheme(readTheme());

const rootElement = document.getElementById("root");

// index.html always contains #root; if it is missing, fail loudly instead of rendering nothing.
if (rootElement === null) {
  throw new Error("Root element #root not found in index.html");
}

createRoot(rootElement).render(
  <StrictMode>
    <App
      queryClient={createQueryClient()}
      router={createBrowserRouter(routes)}
    />
  </StrictMode>,
);
