import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { ToastProvider } from "./components/ui";
import { PWAProvider } from "./lib/pwa";
import { installViewportFix } from "./lib/viewport";
import "./index.css";

installViewportFix();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <PWAProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </PWAProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
