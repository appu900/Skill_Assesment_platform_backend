import express from "express";
import { allow, ROLES } from "../../middleware/auth.js";
import { getAllAssesor } from "../../controller/Assessor-controller.js";

const router = express.Router();

// ** assessors of a former assessment agency, only so the admin can still open its old exams;
// ** CUTM's own assessors live under /v1/offline/admin/assessors
router.get("/aa/:id", allow(ROLES.ADMIN), getAllAssesor);

export default router;
