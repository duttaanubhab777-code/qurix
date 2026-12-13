import { z } from "zod";
import { paginationQueryFields } from "./common.validator.js";

export const leaderboardQuerySchema = z.object({
  query: z.object({
    board: z
      .enum(["TOTAL", "ACADEMIC", "NON_ACADEMIC", "WEEKLY"])
      .optional()
      .default("TOTAL"),
    scope: z.enum(["STUDENT", "STAFF"]).optional().default("STUDENT"),
    ...paginationQueryFields,
  }),
});
