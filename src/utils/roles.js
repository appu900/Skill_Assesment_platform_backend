const ROLES = {
  ADMIN: "Admin",
  TRAINING_PARTNER: "TrainingPartner",
  // ** retired: CUTM conducts every assessment. Kept to recognise old accounts; no route accepts it
  ASSESMENT_AGENCY: "AssesmentAgency",
  SNA: "SNA",
  // ** LC/RC: approves corporate centres, batches and results (what the admin does for government ones)
  LCRC: "LCRC",
  // ** RailTel Training of Assessors module: separate accounts, created by the admin, never mixed with the roles above
  TOA_TRAINING_PARTNER: "ToaTrainingPartner",
  // ** a person trained under RailTel ToA ("assessor" in the FRD); can log in to see results and download certificates
  TOA_ASSESSOR: "ToaAssessor",
  // ** RailTel ToA administrator: separate login, runs the ToA module (the CUTM admin no longer sees ToA data)
  TOA_ADMIN: "ToaAdmin",
};

// ** roles of the skill certification portal; "any logged in user" means one of these, never a ToA account
export const CORE_ROLES = [ROLES.ADMIN, ROLES.TRAINING_PARTNER, ROLES.SNA, ROLES.LCRC];

// ** error code of every refusal of a training partner whose application is not approved
export const TP_NOT_APPROVED = "ApplicationNotApproved";

export default ROLES;
