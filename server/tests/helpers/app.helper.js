import request from "supertest";
import app from "../../src/app.js";

export const getTestApp = () => app;

export const apiRequest = () => request(app);
