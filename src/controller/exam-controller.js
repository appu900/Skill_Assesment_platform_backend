import { StatusCodes } from "http-status-codes";
import ExamService from "../service/Exam-service.js";
import CertificateService from "../service/CertificateService.js";
import upload from "../config/s3-imageUpload-config.js";
import asyncHandler from "../utils/asyncHandler.js";
import runUpload from "../utils/runUpload.js";
import { getPagination } from "../utils/pagination.js";

const examService = new ExamService();
const certificateService = new CertificateService();

const fileUploader = upload.fields([
  { name: "attendanceSheet", maxCount: 1 },
  { name: "resultSheet", maxCount: 1 },
]);

const assignAnExam = asyncHandler(async (req, res) => {
  const exam = await examService.createExam(req.body.courseName, req.body.batchId);
  return res.status(StatusCodes.CREATED).json({
    success: true,
    data: exam,
    message: "exam scheduled sucessfully",
  });
});

const getALlExams = asyncHandler(async (req, res) => {
  const exams = await examService.getALlExamDetails(getPagination(req.query));
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "data fetched sucessfully",
    data: exams,
  });
});

// ** printable sheets of an assessment (after the assessor is assigned)
const examSheetPdf = (kind) =>
  asyncHandler(async (req, res) => {
    const { exam, pdf } = await examService.sheetPdf(req.params.id, kind);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${exam.batchABN}-${kind}-sheet.pdf"`);
    res.send(pdf);
  });
const attendanceSheetPdf = examSheetPdf("attendance");
const resultSheetPdf = examSheetPdf("result");

const assignAssesorToExam = asyncHandler(async (req, res) => {
  const response = await examService.assignAssesor(req.params.id, req.body.assessorId, req.user);
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "assesor assigned",
    data: response,
  });
});

const fetchAExamDetails = asyncHandler(async (req, res) => {
  const response = await examService.getAExamDetails(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "data fetched sucessfully",
  });
});

const getAttendanceSheetForExam = asyncHandler(async (req, res) => {
  const response = await examService.getAttendanceSheet(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "data fetched sucessfully",
  });
});

const changeExamCompleteStatus = asyncHandler(async (req, res) => {
  await runUpload(fileUploader, req, res);
  const response = await examService.updateExamStatus(
    req.params.id,
    req.files?.attendanceSheet?.[0]?.location,
    req.files?.resultSheet?.[0]?.location,
    req.user
  );
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "exam status changed",
    data: response,
  });
});

const addAssesmentDate = asyncHandler(async (req, res) => {
  const response = await examService.updateAssesmentDate(req.params.id, req.body.date, req.user);
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "date updated",
    data: response,
  });
});

const updateStudentAttendanceNumber = asyncHandler(async (req, res) => {
  const response = await examService.updateCandidateAttendanceNumber(
    req.params.id,
    req.body.attendanceNumber,
    req.user
  );
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "attendance number updated",
    data: response,
  });
});

// ** certificates are generated in the background (bullmq), poll the status endpoint for progress
const publishCertificate = asyncHandler(async (req, res) => {
  const response = await examService.publishCeritificates(req.params.id);
  return res.status(StatusCodes.ACCEPTED).json({
    success: true,
    data: response,
    message: "Certificate generation started",
  });
});

const getCertificatePublishStatus = asyncHandler(async (req, res) => {
  const response = await certificateService.getPublishStatus(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
  });
});

export {
  attendanceSheetPdf,
  resultSheetPdf,
  assignAnExam,
  getALlExams,
  assignAssesorToExam,
  fetchAExamDetails,
  getAttendanceSheetForExam,
  changeExamCompleteStatus,
  addAssesmentDate,
  updateStudentAttendanceNumber,
  publishCertificate,
  getCertificatePublishStatus,
};
