import express from "express";
import { allow, ROLES } from "../../middleware/auth.js";
import { batchInvoicePdf, listBatchInvoices } from "../../controller/Batch-invoice-controller.js";

const router = express.Router();
const { ADMIN, TRAINING_PARTNER } = ROLES;

// ** batch payment invoices (issued when a training partner confirms a batch)
router.get("/batches", allow(TRAINING_PARTNER, ADMIN), listBatchInvoices);
router.get("/batch/:id/pdf", allow(TRAINING_PARTNER, ADMIN), batchInvoicePdf);

export default router;
