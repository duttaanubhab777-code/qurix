import api from "./api.js";

export const authApi = {
  register: (payload) => api.post("/auth/register", payload).then((r) => r.data),
  login: (payload) => api.post("/auth/login", payload).then((r) => r.data),
  refresh: () => api.post("/auth/refresh").then((r) => r.data),
  logout: () => api.post("/auth/logout").then((r) => r.data),
  me: () => api.get("/auth/me").then((r) => r.data),

  // Email Sender Hosted Verify (Zero-Proxy Signed Redirect)
  startHostedRegister: (payload) =>
    api.post("/auth/otp/register/start", payload).then((r) => r.data),
  startHostedForgotPassword: (payload) =>
    api.post("/auth/otp/forgot-password/start", payload).then((r) => r.data),
};
