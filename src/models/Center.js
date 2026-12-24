import mongoose from "mongoose";

const centerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  state: {
    type: String,
    required: true,
  },
  // ** no longer asked for (client, 2026-11-20); kept for older centres
  PRN_NO: {
    type: String,
  },

  schemes: [
    {
      schemeName: {
        type: String,
        required: true,
      },
      approveStatus: {
        type: Boolean,
        default: false,
      },
      // ** set by the SNA when it turns the centre down for this scheme
      rejectStatus: {
        type: Boolean,
        default: false,
      },
      rejectReason: {
        type: String,
      },
    },
  ],

  // ** centre head (client, 2026-12-24): asked on every new centre
  centreHeadName: { type: String, trim: true },
  centreHeadMobile: { type: String, trim: true },
  centreHeadEmail: { type: String, trim: true, lowercase: true },

  sanction_order_letter: {
    type: String,
    required: true,
  },
  centerId: {
    type: String,
    required: true,
  },
  // ** not asked for any more (client, 2026-12-11); kept for older centres
  projectId: {
    type: String,
  },

  sectors: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sector",
    },
  ],

  trainingOrganizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "TrainingPartner",
  },
});

const Center = mongoose.model("Center", centerSchema);
export default Center;
