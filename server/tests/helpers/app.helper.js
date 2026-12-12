import request from "supertest";
import { createApp } from "../../src/app.js";

let cachedApp = null;

export const getTestApp = () => {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
};

export const createFreshTestApp = () => createApp();

export const apiRequest = () => request(getTestApp());
