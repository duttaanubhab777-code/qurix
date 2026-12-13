import api from "./api.js";

const fetchMe = () => api.get("/auth/me").then((r) => r.data);

export const authApi = {
  checkUsername: (username) =>
    api
      .get("/auth/check-username", { params: { username } })
      .then((r) => r.data),
  register: (payload) => api.post("/auth/register", payload).then((r) => r.data),
  login: (payload) => api.post("/auth/login", payload).then((r) => r.data),
  refresh: () => api.post("/auth/refresh", {}).then((r) => r.data),
  logout: () => api.post("/auth/logout", {}).then((r) => r.data),
  logoutAll: () => api.post("/auth/logout-all", {}).then((r) => r.data),
  listSessions: () => api.get("/auth/sessions").then((r) => r.data),
  me: fetchMe,
  getMe: fetchMe,

  // Email Sender Hosted Verify (Zero-Proxy Signed Redirect)
  startHostedRegister: (payload) =>
    api.post("/auth/otp/register/start", payload).then((r) => r.data),
  startHostedForgotPassword: (payload) =>
    api.post("/auth/otp/forgot-password/start", payload).then((r) => r.data),
};
