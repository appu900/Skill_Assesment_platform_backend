import express from "express";
import { allow, ROLES } from "../../middleware/auth.js";
import { loginLimiter } from "../../middleware/rateLimiter.js";
import {
  getAllBatchesBySchemeName,
  getAllGovernmentBatchesStateAndScehmeWise,
} from "../../controller/Batch-controller.js";
import {
  approveCenter,
  rejectCenter,
  filterCenterBySchemeAndState,
  getAllApprovedCentersByScheme,
} from "../../controller/CenterController.js";
import { getTrainingPartners,
  approveGovernmentSchemeBatches,
  rejectGovernmentSchemeBatches,
  createSNA,
  getAllSnaDetails,
  snaLogin,
} from "../../controller/SnaController.js";

const router = express.Router();
const { ADMIN, SNA } = ROLES;

router.post("/login", loginLimiter, snaLogin);

// ** admin creates and lists SNA accounts
router.post("/", allow(ADMIN), createSNA);
router.get("/all", allow(ADMIN), getAllSnaDetails);

// ** SNA (scoped to its own state and scheme) or admin
router.get("/batch/query", allow(ADMIN), getAllGovernmentBatchesStateAndScehmeWise);
router.put("/batch/approve/:id", allow(ADMIN), approveGovernmentSchemeBatches);
router.put("/batch/reject/:id", allow(ADMIN), rejectGovernmentSchemeBatches);
router.get("/centers/query", allow(SNA, ADMIN), filterCenterBySchemeAndState);
router.get("/training-partners", allow(SNA, ADMIN), getTrainingPartners);
router.put("/center/approve/:id", allow(SNA, ADMIN), approveCenter);
router.put("/center/reject/:id", allow(SNA, ADMIN), rejectCenter);
router.get("/batches/all/query", allow(SNA, ADMIN), getAllBatchesBySchemeName);

// ** training partners read their approved centers here
router.get("/centers/tp/query", allow(), getAllApprovedCentersByScheme);

export default router;
