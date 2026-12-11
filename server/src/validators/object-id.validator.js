import { z } from "zod";
import { objectIdSchema } from "./common.validator.js";

export const idParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const createParamIdSchema = (paramName = "id") =>
  z.object({
    params: z.object({
      [paramName]: objectIdSchema,
    }),
  });
