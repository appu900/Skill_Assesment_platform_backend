import { StatusCodes } from "http-status-codes";
import upload from "../config/s3-imageUpload-config.js";
import BatchService from "../service/Batch-service.js";
import CertificateService from "../service/CertificateService.js";
import asyncHandler from "../utils/asyncHandler.js";
import runUpload from "../utils/runUpload.js";
import AppError from "../utils/AppError.js";
import { getPagination } from "../utils/pagination.js";
import multer from "multer";

// ** the client's candidate sheet, kept in memory (never stored)
const candidateSheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (/\.(csv|xlsx)$/i.test(file.originalname) ? cb(null, true) : cb(new Error("upload the candidate sheet as .csv or .xlsx"), false)),
}).single("file");

const batchService = new BatchService();
const certificateService = new CertificateService();

const uploadFiles = upload.fields([
  { name: "paymentProof", maxCount: 1 },
  { name: "postInvoice", maxCount: 1 },
]);

const createBatch = asyncHandler(async (req, res) => {
  const batch = await batchService.createBatch(req.body, req.user.id);
  return res.status(StatusCodes.CREATED).json({
    success: true,
    data: batch,
    message: "batch created sucessfully",
  });
});

const addStudentToBatch = asyncHandler(async (req, res) => {
  const student = await batchService.addStudent(req.params.id, req.body, req.user);
  return res.status(StatusCodes.CREATED).json({
    success: true,
    data: student,
    message: "added new student to batch",
  });
});

// ** GET /batch/abn-preview?centerId=&courseCode=: the ABN a new batch of this centre and course will get
const previewAbn = asyncHandler(async (req, res) => {
  const data = await batchService.previewAbn(req.user.id, { centerId: req.query.centerId, courseCode: req.query.courseCode ? String(req.query.courseCode) : undefined });
  return res.status(StatusCodes.OK).json({ success: true, data, message: "ABN preview" });
});

const importStudentsToBatch = asyncHandler(async (req, res) => {
  await runUpload(candidateSheetUpload, req, res);
  const result = await batchService.importStudents(req.params.id, req.file, req.user);
  return res.status(StatusCodes.CREATED).json({ success: true, data: result, message: `${result.imported} candidate(s) imported` });
});

const addToTrainerToBatch = asyncHandler(async (req, res) => {
  const trainer = await batchService.addTrainerTobatch(req.params.id, req.body, req.user);
  return res.status(StatusCodes.CREATED).json({
    success: true,
    data: trainer,
    message: "trainer added sucessfully",
  });
});

const getBatchDetails = asyncHandler(async (req, res) => {
  const response = await batchService.getBatchData(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "data fetched sucessfully",
  });
});

const getIndividualTrainingPartnerBatchDetails = asyncHandler(async (req, res) => {
  const response = await batchService.getBatchesOfTrainingPartner(req.params.trainingPartnerId);
  return res.status(StatusCodes.OK).json({
    message: "data fethed sucessfully",
    success: true,
    data: response,
  });
});

const getAllBatchData = asyncHandler(async (req, res) => {
  const response = await batchService.getAllBatces(getPagination(req.query));
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all batches data fetched sucessfully",
  });
});

const getFilteredBatchData = asyncHandler(async (req, res) => {
  const response = await batchService.filterQueryData(req.query);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "filtered data fetched sucessfully",
  });
});

const bulkTrainersInsertInBatch = asyncHandler(async (req, res) => {
  const response = await batchService.bulkTeacherInsert(
    req.params.id,
    req.body.trainerIds,
    req.user
  );
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "trainers inserted sucessfully",
    data: response,
  });
});

const activeBatch = asyncHandler(async (req, res) => {
  const response = await batchService.activeBatch(req.params.id, req.user);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "batch submission done sucessfully",
  });
});

const addBatchPaymentAmount = asyncHandler(async (req, res) => {
  const response = await batchService.addPaymentCorporatePayment(req.params.id, req.body.amount);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "payment added successfully",
  });
});

const uploadBatchPaymentDetails = asyncHandler(async (req, res) => {
  await runUpload(uploadFiles, req, res);
  // ** one payment proof (client, 2026-12-24: no pre- / post-payment invoices); older clients may still send it as postInvoice
  const proofUrl = req.files?.paymentProof?.[0]?.location ?? req.files?.postInvoice?.[0]?.location;
  if (!proofUrl) {
    throw new AppError("payment proof file is required");
  }
  if (!req.body.transactionId) {
    throw new AppError("transactionId is required");
  }
  const response = await batchService.updateClientPaymentDetails(
    req.params.id,
    null,
    proofUrl,
    req.body.transactionId,
    req.body.paymentPublishedBy,
    req.user
  );
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "payment details uploaded successfully",
  });
});

const getAllBatchPaymentNotification = asyncHandler(async (req, res) => {
  const response = await batchService.getAllPaymentNotifications();
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all payment notification fetched successfully",
  });
});

const getAllCorporatePaymentBatch = asyncHandler(async (req, res) => {
  const response = await batchService.getBatchByCorporatePayment();
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all corporate payment batch fetched successfully",
  });
});

const updateBatchPaymentStatus = asyncHandler(async (req, res) => {
  const response = await batchService.updateFinalPaymentStatus(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "payment status updated successfully",
  });
});

const getAllStudentCertificate = asyncHandler(async (req, res) => {
  const response = await certificateService.getAllCertificates(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all certificates fetched successfully",
  });
});

const getAStudentCertificate = asyncHandler(async (req, res) => {
  const studentCertificate = await certificateService.getASpecificStudnetCertificate(
    req.params.studentId
  );
  return res.status(StatusCodes.OK).json({
    success: true,
    data: studentCertificate,
    message: "certificate data fethed sucessfully",
  });
});

const getPaymentApprovalForGovernemtBatches = asyncHandler(async (req, res) => {
  const response = await batchService.getAllGovernmentBatchesForPaymentApproval();
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all government batches fetched successfully",
  });
});

const getAllGovernmentBatchesStateAndScehmeWise = asyncHandler(async (req, res) => {
  const response = await batchService.filterStateWiseAndScehemWiseData(req.query, req.user);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all government batches fetched successfully",
  });
});

const getAllBatchesBySchemeName = asyncHandler(async (req, res) => {
  const { scheme, state } = req.query;
  if ((!state || !scheme) && req.user.role !== "SNA") {
    throw new AppError("state and scheme are required");
  }
  const response = await batchService.getAllBatchesBySchemeName(scheme, state, req.user);
  return res.status(StatusCodes.OK).json({
    success: true,
    data: response,
    message: "all batches fetched successfully",
  });
});

export {
  createBatch,
  addStudentToBatch,
  importStudentsToBatch,
  previewAbn,
  addToTrainerToBatch,
  getBatchDetails,
  getIndividualTrainingPartnerBatchDetails,
  getAllBatchData,
  getFilteredBatchData,
  bulkTrainersInsertInBatch,
  activeBatch,
  addBatchPaymentAmount,
  uploadBatchPaymentDetails,
  getAllBatchPaymentNotification,
  getAllCorporatePaymentBatch,
  updateBatchPaymentStatus,
  getAllStudentCertificate,
  getPaymentApprovalForGovernemtBatches,
  getAllGovernmentBatchesStateAndScehmeWise,
  getAllBatchesBySchemeName,
  getAStudentCertificate,
};
