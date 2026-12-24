import mongoose from "mongoose";
import BatchRepository from "../repository/Batch-repository.js";
import StudentRepository from "../repository/student-repository.js";
import TrainerRepository from "../repository/Trainer-Repository.js";
import TrainingPartnerRepository from "../repository/TrainingPartner-Repository.js";
import CenterRepository from "../repository/Center-repository.js";
import InvoiceService from "./InvoiceService.js";
import SchemeRepository from "../repository/SchemeRepository.js";
import ConfigService from "./ConfigService.js";
import AppError from "../utils/AppError.js";
import ROLES from "../utils/roles.js";
import { omit } from "../utils/fieldFilter.js";
import { assertOwnerOrAdmin, isSameId } from "../utils/ownership.js";
import Student from "../models/Student.model.js";
import Sequence from "../models/sequence.model.js";
import getStateCode from "../utils/stateCodes.js";
import { CANDIDATE_COLUMNS, parseSheetDate, readCandidateSheet } from "../utils/candidateSheet.js";

const MAX_IMPORT_ROWS = 500;
const dayCount = (start, end) => (start && end ? Math.max(1, Math.round((new Date(end) - new Date(start)) / 86_400_000) + 1) : undefined);
const blank = (value) => value === undefined || value === null || String(value).trim() === "";

// ** status / payment fields that are only changed by the workflow, never by the client payload
const PROTECTED_BATCH_FIELDS = [
  "_id",
  "ABN_Number",
  "tpcode",
  "trainingOrganization",
  "trainingOrganizationId",
  "approvedByGovernmentBody",
  "rejectedByGovernmentBody",
  "governmentRejectionReason",
  "certificateIssued",
  "resultPublished",
  "isAssigned",
  "status",
  "students",
  "trainers",
  "assessorName",
  "assessorId",
  "prePaymentInvoice",
  "postPaymentInvoice",
  "clientPaymentStatus",
  "paymentStatus",
  "paymentPublishedBy",
  "transactionId",
  "batchActivePermission",
  "amountToPaid",
  "perStudentCost",
  "batchCompletedStatus",
  "createdAt",
  "updatedAt",
];

// ** fields of a student that are only set by marks / exam / certificate workflows
const PROTECTED_STUDENT_FIELDS = [
  "_id",
  "redg_No",
  "markUploadStatus",
  "marks",
  "absent",
  "certificate",
  "DateOfIssueMarksheet",
  "Grade",
  "enrolledBatch",
  "trainingPartner",
  "createdAt",
  "updatedAt",
];

class BatchService {
  constructor() {
    this.batchRepository = new BatchRepository();
    this.studentRepository = new StudentRepository();
    this.trainerRepository = new TrainerRepository();
    this.trainingPartnerRepository = new TrainingPartnerRepository();
    this.centerRepository = new CenterRepository();
    this.invoiceService = new InvoiceService();
    this.schemeRepository = new SchemeRepository();
    this.configService = new ConfigService();
  }

  async getBatchOrFail(batchId) {
    const batch = await this.batchRepository.get(batchId);
    if (!batch) {
      throw AppError.notFound("batch not found");
    }
    return batch;
  }

  // ** batch that the logged in training partner owns (admin can access every batch)
  async getOwnedBatch(batchId, user) {
    const batch = await this.getBatchOrFail(batchId);
    assertOwnerOrAdmin(batch.trainingOrganizationId, user, "This batch does not belong to you");
    return batch;
  }

  // ** names of the students of a batch that have no profile pic (one query instead of one per student)
  async checkImageForStudents(batch) {
    const students = await this.studentRepository.getStudentsByIds(batch.students);
    const studentsWithOutImage = students
      .filter((student) => !student.profilepic)
      .map((student) => student.name);
    return { flag: studentsWithOutImage.length === 0, studentsWithOutImage };
  }

  async schemeTypeOf(schemeName) {
    return (await this.schemeRepository.findBySchemeName(schemeName))?.schemeType;
  }

  // ** what the ABN of a new batch will look like: state code + TP code + course code + running number.
  // ** the number is only a preview; it is fixed when the batch is created
  async previewAbn(trainingPartnerId, { centerId, courseCode } = {}) {
    const tp = await this.trainingPartnerRepository.get(trainingPartnerId);
    if (!tp) throw AppError.notFound("training partner not found");
    const center = centerId ? await this.centerRepository.get(centerId) : null;
    if (centerId && (!center || !isSameId(center.trainingOrganizationId, tp._id))) throw new AppError("center does not belong to this training partner");
    const sequence = await Sequence.findById("s1").lean();
    const prefix = `${center ? getStateCode(center.state) ?? "" : ""}${tp.tpCode ?? ""}${courseCode ?? ""}`;
    return { prefix, nextNumber: (sequence?.seq ?? 0) + 1, example: `${prefix}${(sequence?.seq ?? 0) + 1}` };
  }

  async createBatch(data, trainingPartnerId) {
    const trainingPartner = await this.trainingPartnerRepository.get(trainingPartnerId);
    if (!trainingPartner) {
      throw AppError.notFound("training partner not found");
    }
    if (trainingPartner.applicationStatus !== "Approved") {
      throw AppError.forbidden("training partner is not approved");
    }

    const payload = omit(data, PROTECTED_BATCH_FIELDS);

    if (!payload.centerId) throw new AppError("centre is required");
    const center = await this.centerRepository.get(payload.centerId);
    if (!center || !isSameId(center.trainingOrganizationId, trainingPartner._id)) {
      throw new AppError("center does not belong to this training partner");
    }
    // ** a batch always runs the scheme the TP chose at signup, on a centre approved for it
    if (!center.schemes?.some((entry) => entry.schemeName === trainingPartner.scheme && entry.approveStatus)) {
      throw new AppError(`this centre is not yet approved for ${trainingPartner.scheme}`);
    }
    payload.scheme = trainingPartner.scheme;
    payload.schemeType = trainingPartner.schemeType || (await this.schemeTypeOf(trainingPartner.scheme));

    payload.trainingOrganization = trainingPartner.organizationName;
    payload.trainingOrganizationId = trainingPartner._id;
    // ** tp code is part of the ABN, take it from the training partner instead of the client
    payload.tpcode = trainingPartner.tpCode;

    return this.batchRepository.create(payload);
  }

  // ** a candidate of this batch: the sheet / form values, with course, centre and training period from the batch when left empty
  candidatePayload(batch, values) {
    const payload = omit(values, PROTECTED_STUDENT_FIELDS);
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value === "string") payload[key] = value.trim();
    }
    const defaults = {
      sector_name: batch.sectorName,
      course: batch.courseName,
      courseCode: batch.courseCode,
      traininstartdate: batch.startDate,
      trainingenddate: batch.endDate,
      trainingHours: batch.courseDuration,
      totalhours: batch.courseDuration,
      totaldays: dayCount(batch.startDate, batch.endDate),
    };
    for (const [key, value] of Object.entries(defaults)) {
      if (blank(payload[key]) && !blank(value)) payload[key] = value;
    }
    payload.cenid = batch.CenterCode;
    payload.enrolledBatch = batch._id;
    payload.trainingPartner = batch.trainingOrganizationId;
    return payload;
  }

  async addStudent(batchId, data, user) {
    const batch = await this.getOwnedBatch(batchId, user);
    if (batch.batchActivePermission) {
      throw new AppError("batch is already confirmed, candidates cannot be added");
    }
    if (!data.MPR_Id) {
      throw new AppError("MPR Id is required");
    }
    const studentWithSameMprId = await this.studentRepository.getStudentWithMprId(String(data.MPR_Id).trim());
    if (studentWithSameMprId) {
      throw AppError.conflict("Student with same MPR ID already exists");
    }

    const student = await this.studentRepository.create(this.candidatePayload(batch, data));
    batch.students.push(student._id);
    await batch.save();
    return student;
  }

  // ** candidates from the client's sheet (CSV or Excel). Every row is checked first; one bad row imports nothing
  async importStudents(batchId, file, user) {
    const batch = await this.getOwnedBatch(batchId, user);
    if (batch.batchActivePermission) {
      throw new AppError("batch is already confirmed, candidates cannot be added");
    }
    if (!file?.buffer?.length) throw new AppError("choose the candidate sheet (.csv or .xlsx)");

    const { rows, missing } = await readCandidateSheet(file.buffer, file.originalname);
    if (missing.length) throw new AppError(`the sheet is missing these columns: ${missing.join(", ")}. Use the candidate template.`);
    if (!rows.length) throw new AppError("the sheet has no candidate rows");
    if (rows.length > MAX_IMPORT_ROWS) throw new AppError(`at most ${MAX_IMPORT_ROWS} candidates per upload`);

    const headerOf = Object.fromEntries(CANDIDATE_COLUMNS.map((column) => [column.field, column.header]));
    const mprIds = rows.map(({ values }) => String(values.MPR_Id ?? "").trim()).filter(Boolean);
    const taken = new Set((await Student.find({ MPR_Id: { $in: mprIds } }).select("MPR_Id").lean()).map((student) => student.MPR_Id));
    const seen = new Map();
    const problems = [];
    const docs = [];

    for (const { row, values } of rows) {
      const errors = [];
      const flagged = new Set(); // ** fields already reported, so the model does not report them a second time
      const raw = { ...values };
      for (const column of CANDIDATE_COLUMNS) {
        const value = raw[column.field];
        if (blank(value)) {
          delete raw[column.field];
          continue;
        }
        if (column.type === "date") {
          const date = parseSheetDate(value);
          if (date) raw[column.field] = date;
          else {
            errors.push(`${column.header}: "${value}" is not a date (use DD-MM-YYYY)`);
            flagged.add(column.field);
            delete raw[column.field];
          }
        } else if (column.type === "number") {
          const number = Number(String(value).trim());
          if (Number.isFinite(number) && number >= 0) raw[column.field] = number;
          else {
            errors.push(`${column.header}: "${value}" is not a number`);
            flagged.add(column.field);
            delete raw[column.field];
          }
        } else {
          raw[column.field] = String(value instanceof Date ? value.toISOString().slice(0, 10) : value).trim();
        }
      }
      const mpr = raw.MPR_Id;
      if (mpr && taken.has(mpr)) errors.push(`${headerOf.MPR_Id}: ${mpr} is already registered`);
      if (mpr && seen.has(mpr)) errors.push(`${headerOf.MPR_Id}: ${mpr} is also on row ${seen.get(mpr)}`);
      if (mpr) seen.set(mpr, row);
      if (raw.mobile && !/^[6-9]\d{9}$/.test(raw.mobile)) errors.push(`${headerOf.mobile}: "${raw.mobile}" must be a 10 digit mobile number`);
      if (raw.pincode && !/^\d{6}$/.test(raw.pincode)) errors.push(`${headerOf.pincode}: "${raw.pincode}" must be 6 digits`);
      if (raw.email && !/^\S+@\S+\.\S+$/.test(raw.email)) errors.push(`${headerOf.email}: "${raw.email}" is not an email`);

      const doc = new Student(this.candidatePayload(batch, raw));
      const invalid = doc.validateSync();
      for (const [field, error] of Object.entries(invalid?.errors ?? {})) {
        if (flagged.has(field)) continue;
        errors.push(`${headerOf[field] ?? field}: ${error.kind === "required" ? "required" : error.message}`);
      }
      if (errors.length) problems.push({ row, mprId: mpr ?? null, errors });
      else docs.push(doc);
    }

    if (problems.length) {
      throw new AppError(`${problems.length} row(s) need fixing; nothing was imported`, 400, "CandidateSheetInvalid", { rows: problems });
    }

    // ** one by one so every candidate gets its registration number; undone if anything fails half way
    const created = [];
    try {
      for (const doc of docs) created.push(await doc.save());
      batch.students.push(...created.map((student) => student._id));
      await batch.save();
    } catch (error) {
      await Student.deleteMany({ _id: { $in: created.map((student) => student._id) } });
      throw error;
    }
    return { imported: created.length };
  }

  async addTrainerTobatch(batchId, data, user) {
    const batch = await this.getOwnedBatch(batchId, user);
    const trainer = await this.trainerRepository.create({
      ...omit(data, ["_id", "batches", "resultSheet"]),
      trainingPartner: batch.trainingOrganizationId,
    });
    trainer.batches.push(batch._id);
    batch.trainers.push(trainer._id);
    await batch.save();
    await trainer.save();
    return trainer;
  }

  async getBatchData(batchId) {
    return this.batchRepository.getBatchDetails(batchId);
  }

  async getBatchesOfTrainingPartner(id) {
    return this.batchRepository.getAllbatchesForAnIndividualTrainingPartner(id);
  }

  async getAllBatces(pagination) {
    return this.batchRepository.getAllBatches(pagination);
  }

  async filterQueryData(query) {
    const { state, sector, course, trainingOrganization } = query;
    const queryObject = {};
    if (state) {
      queryObject.state = String(state);
    }
    if (sector) {
      queryObject.sectorName = String(sector);
    }
    if (course) {
      queryObject.courseName = String(course);
    }
    if (trainingOrganization) {
      queryObject.trainingOrganization = String(trainingOrganization);
    }
    return this.batchRepository.filterData(queryObject);
  }

  // ** adds existing trainers (ids from the frontend) of the same training partner to the batch
  async bulkTeacherInsert(batchId, data, user) {
    const batch = await this.getOwnedBatch(batchId, user);
    if (!Array.isArray(data) || data.length === 0) {
      throw new AppError("trainerIds should be a non empty array");
    }
    if (!data.every((id) => mongoose.isValidObjectId(id))) {
      throw new AppError("trainerIds contains an invalid id");
    }

    const trainers = await this.trainerRepository.model.find({
      _id: { $in: data },
      trainingPartner: batch.trainingOrganizationId,
    });
    if (trainers.length !== new Set(data.map(String)).size) {
      throw new AppError("some trainers do not exist or belong to another training partner");
    }

    trainers.forEach((trainer) => batch.trainers.addToSet(trainer._id));
    return batch.save();
  }

  // ** final submission of the batch by the training partner, calculates the payable amount
  async activeBatch(batchId, user) {
    const batch = await this.getOwnedBatch(batchId, user);

    if (batch.batchActivePermission === true) {
      throw new AppError("batch is already Submitted");
    }
    // ** the rules and the fee come from the configuration (mongodb, cached in redis), most specific scope wins
    const context = {
      schemeType: batch.schemeType,
      scheme: batch.scheme,
      trainingPartnerId: String(batch.trainingOrganizationId),
    };
    const [rules, fees] = await Promise.all([this.configService.get("batchRules", context), this.configService.get("fees", context)]);

    const candidates = batch.students.length;
    if (candidates === 0 || candidates < rules.minCandidates) {
      throw new AppError(`a batch needs at least ${Math.max(rules.minCandidates, 1)} candidate(s) before it can be submitted`);
    }
    if (rules.maxCandidates > 0 && candidates > rules.maxCandidates) {
      throw new AppError(`a batch can have at most ${rules.maxCandidates} candidates`);
    }
    if (rules.requireTrainer && batch.trainers.length === 0) {
      throw new AppError("Please add atleast One Trainer");
    }
    if (rules.requireCandidatePhoto) {
      const { flag, studentsWithOutImage } = await this.checkImageForStudents(batch);
      if (flag === false) {
        throw new AppError(`students ${studentsWithOutImage.join(", ")} has no profile pic`);
      }
    }

    const perStudentCost = await this.ratePerCandidate(batch, fees);
    const totalAmount = Math.round(perStudentCost * candidates * (1 + fees.gstPercent / 100) * 100) / 100;

    await this.batchRepository.activateBatchByClient(batchId, totalAmount, perStudentCost, batch.schemeType !== "Corporate");
    // ** the payment invoice the TP sees right after submitting (corporate: once the admin sets the agreed amount)
    if (totalAmount > 0) {
      await this.invoiceService.issueForBatch(batch, { candidates, rate: perStudentCost, gstPercent: fees.gstPercent, total: totalAmount });
    }
    return true;
  }

  // ** per-candidate rate from the source the fees setting names
  async ratePerCandidate(batch, fees) {
    if (fees.rateSource === "fixed") {
      return fees.perCandidate;
    }
    if (fees.rateSource === "trainingPartner") {
      const tp = await this.trainingPartnerRepository.get(batch.trainingOrganizationId);
      return tp?.organizationCorporatePaymentFee || 0;
    }
    const scheme = await this.schemeRepository.findBySchemeName(batch.scheme);
    if (!scheme) {
      throw AppError.notFound(`scheme ${batch.scheme} not found`);
    }
    return scheme.pricePerStudent;
  }

  // ** admin sets the payable amount of a corporate batch manually
  async addPaymentCorporatePayment(batchId, amount) {
    const batch = await this.getBatchOrFail(batchId);
    if (batch.schemeType !== "Corporate") {
      throw new AppError("this batch is not corporate type");
    }
    if (batch.batchActivePermission === false) {
      throw new AppError("this batch is not ready to accept payment");
    }
    if (batch.paymentStatus) {
      throw new AppError("this batch is already paid");
    }
    const payableAmount = Number(amount);
    if (Number.isNaN(payableAmount) || payableAmount <= 0) {
      throw new AppError("amount must be a positive number");
    }

    batch.amountToPaid = payableAmount;
    const response = await batch.save();

    // ** the agreed corporate amount is the total payable
    const candidates = Math.max(batch.students.length, 1);
    await this.invoiceService.issueForBatch(batch, { candidates, rate: payableAmount / candidates, gstPercent: 0, total: payableAmount });
    return response;
  }

  // ** tp uploads the pre and post payment invoice with the transaction id
  async updateClientPaymentDetails(
    batchId,
    preinVoiceUrl,
    postInvoiceUrl,
    transactionId,
    paymentPublishedBy,
    user
  ) {
    const batch = await this.getOwnedBatch(batchId, user);
    if (!batch.batchActivePermission) {
      throw new AppError("submit the batch before uploading payment details");
    }
    if (batch.paymentStatus) {
      throw new AppError("payment of this batch is already approved");
    }
    batch.clientPaymentStatus = true;
    batch.prePaymentInvoice = preinVoiceUrl;
    batch.postPaymentInvoice = postInvoiceUrl;
    batch.paymentPublishedBy = paymentPublishedBy;
    batch.transactionId = transactionId;
    return batch.save();
  }

  async getAllPaymentNotifications() {
    return this.batchRepository.getBatchesByPendingPayment();
  }

  async getBatchByCorporatePayment() {
    return this.batchRepository.getAllBatchByCorporatePayment();
  }

  // ** admin approves the payment of a batch
  async updateFinalPaymentStatus(batchId) {
    const batch = await this.getBatchOrFail(batchId);
    if (!batch.clientPaymentStatus) {
      throw new AppError("training partner has not uploaded the payment details yet");
    }
    if (!batch.approvedByGovernmentBody) {
      if (batch.schemeType === "Corporate") throw new AppError("corporate batch is not approved by the LC/RC yet");
      // ** batches submitted while the SNA still approved batches: no approval is needed any more
      if (!batch.batchActivePermission) throw new AppError("batch is not submitted yet");
      batch.approvedByGovernmentBody = true;
    }

    await this.batchRepository.updatePayamentStatus(batchId);
    await this.invoiceService.upsertBatchInvoice(batch._id, {
      payer: "TrainingPartner",
      payee: "Admin",
      purpose: "batch payment",
      amount: batch.amountToPaid,
      paymentStatus: true,
      paymentDate: new Date(),
      transactionId: batch.transactionId,
      TrainingPartnerId: batch.trainingOrganizationId,
      BatchId: batch._id,
    });
    return true;
  }

  // ** all government batches that are approved by SNAs and wait for payment approval
  async getAllGovernmentBatchesForPaymentApproval() {
    return this.batchRepository.getAllGovernmentBatchesPendingPaymentData();
  }

  // ** an SNA only sees the batches of its own state and scheme
  async filterStateWiseAndScehemWiseData(query, user) {
    const queryObject = {};
    const state = user?.role === ROLES.SNA ? user.state : query.state;
    const scheme = user?.role === ROLES.SNA ? user.scheme : query.scheme;
    if (state) {
      queryObject.state = String(state);
    }
    if (scheme) {
      queryObject.scheme = String(scheme);
    }
    queryObject.batchActivePermission = true;
    queryObject.approvedByGovernmentBody = false;
    return this.batchRepository.filterData(queryObject);
  }

  // ** approval of a government batch by the SNA of the same state and scheme
  async approveGovernmentBatch(batchId, user) {
    const batch = await this.getBatchOrFail(batchId);
    if (user?.role === ROLES.SNA && (batch.scheme !== user.scheme || batch.state !== user.state)) {
      throw AppError.forbidden("This batch does not belong to your state or scheme");
    }
    if (batch.schemeType === "Corporate") {
      throw new AppError("corporate batches do not need SNA approval");
    }
    if (!batch.batchActivePermission) {
      throw new AppError("batch is not submitted yet");
    }
    batch.approvedByGovernmentBody = true;
    const response = await batch.save();
    return {
      batchId: response._id,
      sucess: true,
    };
  }

  // ** LC/RC: corporate batches; "pending" = submitted and waiting for approval
  async getCorporateBatches(status) {
    const query = { schemeType: "Corporate" };
    if (status === "pending") {
      query.batchActivePermission = true;
      query.approvedByGovernmentBody = false;
    }
    return this.batchRepository.filterData(query);
  }

  // ** LC/RC approves a submitted corporate batch (same flag the SNA sets on government batches)
  async approveCorporateBatch(batchId) {
    const batch = await this.getBatchOrFail(batchId);
    if (batch.schemeType !== "Corporate") {
      throw new AppError("only corporate batches are approved by the LC/RC");
    }
    if (!batch.batchActivePermission) {
      throw new AppError("batch is not submitted yet");
    }
    batch.approvedByGovernmentBody = true;
    await batch.save();
    return { batchId: batch._id, approved: true };
  }

  async rejectCorporateBatch(batchId, reason) {
    const batch = await this.getBatchOrFail(batchId);
    if (batch.schemeType !== "Corporate") {
      throw new AppError("only corporate batches are rejected by the LC/RC");
    }
    return this.sendBatchBack(batch, reason);
  }

  // ** a submitted, unapproved batch goes back to the training partner as a draft with a reason
  async sendBatchBack(batch, reason) {
    const final = batch.paymentStatus || (batch.schemeType === "Corporate" && batch.approvedByGovernmentBody);
    if (!batch.batchActivePermission || final) {
      throw new AppError("only submitted batches that are not approved or paid yet can be sent back");
    }
    if (!reason || !String(reason).trim()) {
      throw new AppError("Please give a reason for the rejection");
    }
    batch.batchActivePermission = false;
    batch.amountToPaid = 0;
    batch.perStudentCost = 0;
    batch.rejectedByGovernmentBody = true;
    batch.governmentRejectionReason = String(reason).trim().slice(0, 500);
    batch.approvedByGovernmentBody = false;
    await batch.save();
    await this.invoiceService.cancelForBatch(batch._id, batch.governmentRejectionReason);
    return { batchId: batch._id, rejected: true };
  }

  // ** the SNA sends a submitted government batch back to the training partner with a reason;
  // ** it becomes a draft again so candidates can be fixed and the batch resubmitted
  async rejectGovernmentBatch(batchId, reason, user) {
    const batch = await this.getBatchOrFail(batchId);
    if (user?.role === ROLES.SNA && (batch.scheme !== user.scheme || batch.state !== user.state)) {
      throw AppError.forbidden("This batch does not belong to your state or scheme");
    }
    if (batch.schemeType === "Corporate") {
      throw new AppError("corporate batches do not need SNA approval");
    }
    return this.sendBatchBack(batch, reason);
  }


  async getAllBatchesBySchemeName(schemeName, state, user) {
    if (user?.role === ROLES.SNA) {
      return this.batchRepository.getBatchesBySchemeName(user.scheme, user.state);
    }
    return this.batchRepository.getBatchesBySchemeName(String(schemeName), String(state));
  }
}

export default BatchService;
