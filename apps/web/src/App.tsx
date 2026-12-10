import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { RouterProvider, type RouteObject } from "react-router";
import { Layout, NotFound, RouteError } from "./components/Layout.tsx";
import { ToastProvider } from "./components/Toasts.tsx";
import { Home } from "./routes/Home.tsx";
import { NewRelease } from "./routes/NewRelease.tsx";
import { ReleaseDetailPage } from "./routes/ReleaseDetail.tsx";

/** The routes of the SPA (ADR-0013). The API serves index.html for them, so deep links work. */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/releases/new", element: <NewRelease /> },
      { path: "/releases/:id", element: <ReleaseDetailPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
];

interface AppProps {
  readonly queryClient: QueryClient;
  /** A browser router in the app, a memory router in tests. */
  readonly router: Parameters<typeof RouterProvider>[0]["router"];
}

export function App({ queryClient, router }: AppProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}
