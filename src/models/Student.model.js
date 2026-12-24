import mongoose from "mongoose";
import StudentCounter from "./StudentCounter.js";

const StudentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
    },
    MPR_Id: {
      type: String,
      required: [true, "MPR Id is required"],
    },
    SNA_Id: {
      type: String,
      required: [true, "SNA Id is required"],
    },

    markUploadStatus: {
      type: Boolean,
      default: false,
    },
    fathername: {
      type: String,
      required: [true, "Father's name is required"],
    },
    mothername: {
      type: String,
      required: [true, "Mother's name is required"],
    },
    dob: {
      type: Date,
      required: [true, "Date of Birth is required"],
    },
    gender: {
      type: String,
      required: [true, "Gender is required"],
    },
    religion: {
      type: String,
      required: [true, "Religion is required"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
    },
    nationality: {
      type: String,
      required: [true, "Nationality is required"],
    },
    generalqualification: {
      type: String,
      required: [true, "General Qualification is required"],
    },
    address: {
      type: String,
      required: [true, "Address is required"],
    },
    state: {
      type: String,
      required: [true, "State is required"],
    },
    district: {
      type: String,
      required: [true, "District is required"],
    },
    city: {
      type: String,
      required: [true, "City is required"],
    },
    pincode: {
      type: String,
      required: [true, "Pincode is required"],
    },
    mobile: {
      type: String,
      required: [true, "Mobile number is required"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
    },
    sector_name: {
      type: String,
      required: [true, "Sector name is required"],
    },
    course: {
      type: String,
      required: [true, "Course is required"],
    },
    // ** not in the client's candidate sheet; kept for older candidates
    module: {
      type: String,
    },
    // ** client candidate sheet (2026-12-12): Sector Code, Course Code, No of OJT Hours
    sectorCode: {
      type: String,
      trim: true,
    },
    courseCode: {
      type: String,
      trim: true,
    },
    ojtHours: {
      type: Number,
      min: 0,
      default: 0,
    },
    uid: {
      type: String,
      required: [true, "UID is required"],
    },
    traininstartdate: {
      type: Date,
      required: [true, "Training start date is required"],
    },
    trainingenddate: {
      type: Date,
      required: [true, "Training end date is required"],
    },
    trainingHours: {
      type: Number,
      required: [true, "Training hours are required"],
    },
    totalhours: {
      type: Number,
      required: [true, "Total hours are required"],
    },
    totaldays: {
      type: Number,
      required: [true, "Total days are required"],
    },
    cenid: {
      type: String,
      required: [true, "Center ID is required"],
    },
    profilepic: {
      type: String,
      required: false,
    },
    trainingPartner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingPartner",
    },
    enrolledBatch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
    },
    marks: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Mark",
    },
    absent: {
      type: Boolean,
      default: false,
    },
    certificate: {
      type: String,
    },

    DateOfIssueMarksheet:{
      type: Date,
    },

    Grade: {
      type: String,
    },
    redg_No: {
      type: String,
      // required: [true, "Registration number is required"],
    },
  },
  {
    timestamps: true,
  }
);


StudentSchema.index({ enrolledBatch: 1 });
StudentSchema.index({ MPR_Id: 1 });
StudentSchema.index({ trainingPartner: 1 });

// ** registration number is generated once when the student is created
StudentSchema.pre("save", async function () {
  if (this.isNew) {
    const counter = await StudentCounter.findByIdAndUpdate(
      "s1",
      { $inc: { counter: 1 } },
      { new: true, upsert: true }
    );
    this.redg_No = `321${counter.counter}`;
  }
})

const Student = mongoose.model("Student", StudentSchema);
export default Student;





