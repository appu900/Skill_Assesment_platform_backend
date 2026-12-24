import express from "express";
import { allow, ROLES } from "../../middleware/auth.js";
import {
  addAssesmentDate,
  assignAnExam,
  assignAssesorToExam,
  changeExamCompleteStatus,
  fetchAExamDetails,
  getALlExams,
  getAttendanceSheetForExam,
  updateStudentAttendanceNumber,
  attendanceSheetPdf,
  resultSheetPdf,
} from "../../controller/exam-controller.js";

const router = express.Router();
const { ADMIN } = ROLES;

// ** admin
router.post("/create", allow(ADMIN), assignAnExam);

// ** CUTM conducts the assessment: the admin records everything
router.put("/addassessor/:id", allow(ADMIN), assignAssesorToExam);
router.put("/status/:id", allow(ADMIN), changeExamCompleteStatus);
router.get("/:id/attendance-sheet.pdf", allow(ADMIN), attendanceSheetPdf);
router.get("/:id/result-sheet.pdf", allow(ADMIN), resultSheetPdf);
router.put("/assesmentdate/:id", allow(ADMIN), addAssesmentDate);
router.put("/attendance/:id", allow(ADMIN), updateStudentAttendanceNumber);

// ** any logged in user
router.get("/all", allow(), getALlExams);
router.get("/attendance/:id", allow(), getAttendanceSheetForExam);
router.get("/:id", allow(), fetchAExamDetails);

export default router;
