import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import ErrorBoundary from "./components/ui/ErrorBoundary.jsx";
import App from "./App.jsx";
import MaintenanceGate from "./components/ui/MaintenanceGate.jsx";
import "./styles/index.css";
import "./styles/motion.css";
import "./styles/theme-dark-overrides.css";
import "./styles/print.css";
import "./styles/skin.css";
import { registerServiceWorker } from "./utils/pwa.js";

registerServiceWorker();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary title="Application Error">
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
            <ToastProvider>
              <MaintenanceGate>
                <App />
              </MaintenanceGate>
            </ToastProvider>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>
);

