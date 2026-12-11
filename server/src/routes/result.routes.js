import { Router } from "express";
import * as resultController from "../controllers/result.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  listResultsSchema,
  resultIdParamSchema,
} from "../validators/attempt.validator.js";

const router = Router();

router.get("/", requireAuth, validate(listResultsSchema), resultController.listMyResults);
router.get("/:id", requireAuth, validate(resultIdParamSchema), resultController.getResultById);

export default router;
