import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ConfirmProvider } from "./context/ConfirmContext";
import { TenantProvider } from "./context/TenantContext";
import { GlobalErrorBoundary } from "./components/ui/GlobalErrorBoundary";
import "./index.css";

// Service Worker registration is handled by vite-plugin-pwa's injected registerSW.js.

const container = document.getElementById("root");
const root = createRoot(container!);
root.render(
  <React.StrictMode>
    <GlobalErrorBoundary>
      <ConfirmProvider>
        <TenantProvider>
          <App />
        </TenantProvider>
      </ConfirmProvider>
    </GlobalErrorBoundary>
  </React.StrictMode>
);
