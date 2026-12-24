import mongoose from "mongoose";

// ** batchId -> ABN number of the training partner
// **  request -> batch
// **  response -> batch

const examSchema = new mongoose.Schema(
  {
    batchABN: {
      type: String,
      required: true,
    },

    certificateIssued: {
      type: Boolean,
      default: false,
    },

    // ** state of the background certificate publishing job
    certificateStatus: {
      type: String,
      enum: ["not-started", "queued", "processing", "completed", "failed"],
      default: "not-started",
    },
    certificateError: {
      type: String,
    },
    certificatesIssuedCount: {
      type: Number,
      default: 0,
    },

    batchPaymentAmount: {
      type: Number,
    },
    markUploadAndExamCompleteStatus: {
      type: Boolean,
      default: false,
    },
    course: { type: String, required: true },
    courseCode: { type: String },
    courseCredit: { type: String },
    courseLevel: { type: String },
    CenterName: {
      type: String,
    },
    CenterCode: {
      type: String,
    },
    assesmentdate: { type: String },
    month: {
      type: String,
    },
    year: {
      type: String,
    },
    status: {
      type: String,
      default: "not-started",
      enum: ["not-started", "completed"],
    },
    scheme: {
      type: String,
      required: true,
    },
    tpcode: {
      type: String,
    },
    sector: {
      type: String,
      required: true,
    },
    state: {
      type: String,
      required: true,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
    },
    // ** null when CUTM conducts the assessment itself (no assessment agency in AMASY, client 2026-11-24)
    assesmentAgencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AssesmentAgency",
      default: null,
    },
    assesmentAgency: {
      type: String,
      required: true,
    },
    // ** CUTM's own assessor (offline wing "CUTM assessors") for exams CUTM conducts
    cutmAssessorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OfflineAssessor",
      default: null,
    },
    cutmAssessorName: { type: String, default: null },
    TrainingOrganization: {
      type: String,
      required: true,
    },
    TrainingPartnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingPartner",
      required: true,
    },
    AssessorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessor",
    },
    totalStudents: {
      type: Number,
    },
    presentStudents: {
      type: Number,
    },
    totalNoOfStudentAbsent: {
      type: Number,
    },
    paymentStatus: {
      type: Boolean,
      default: false,
    },

    attendanceSheet: {
      type: String,
    },
    resultSheet: {
      type: String,
    },
    // ** set when the approving body (admin, or LC/RC for corporate) sends the result back to CUTM for correction
    resultRejectionReason: {
      type: String,
      default: null,
    },
    perStudentCost: {
      type: Number,
    },

    images: [
      {
        type: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

examSchema.index({ batchId: 1 });
examSchema.index({ assesmentAgencyId: 1, month: 1, year: 1 });

const Exam = mongoose.model("Exam", examSchema);
export default Exam;
