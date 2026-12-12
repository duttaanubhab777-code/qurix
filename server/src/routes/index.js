import { Router } from "express";
import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";
import userRoutes from "./user.routes.js";
import adminRoutes from "./admin.routes.js";
import examRoutes from "./exam.routes.js";
import subjectRoutes from "./subject.routes.js";
import chapterRoutes from "./chapter.routes.js";
import passageRoutes from "./passage.routes.js";
import questionRoutes from "./question.routes.js";
import blueprintRoutes from "./blueprint.routes.js";
import testRoutes from "./test.routes.js";
import attemptRoutes from "./attempt.routes.js";
import resultRoutes from "./result.routes.js";
import analyticsRoutes from "./analytics.routes.js";
import uploadRoutes from "./upload.routes.js";
import notificationRoutes from "./notification.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/admin", adminRoutes);
router.use("/exams", examRoutes);
router.use("/subjects", subjectRoutes);
router.use("/chapters", chapterRoutes);
router.use("/passages", passageRoutes);
router.use("/questions", questionRoutes);
router.use("/blueprints", blueprintRoutes);
router.use("/tests", testRoutes);
router.use("/attempts", attemptRoutes);
router.use("/results", resultRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/uploads", uploadRoutes);
router.use("/notifications", notificationRoutes);

export default router;
