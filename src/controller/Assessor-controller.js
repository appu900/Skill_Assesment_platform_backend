import { StatusCodes } from "http-status-codes";
import AssessorRepository from "../repository/Assessor-Repository.js";
import asyncHandler from "../utils/asyncHandler.js";

const assessorRepository = new AssessorRepository();

// ** assessors of a former assessment agency (read only, for the admin opening its old exams)
const getAllAssesor = asyncHandler(async (req, res) => {
  const response = await assessorRepository.getAllAssesorByAssesmentAgencyId(req.params.id);
  return res.status(StatusCodes.OK).json({
    success: true,
    message: "all assessor fetched",
    data: response,
  });
});

export { getAllAssesor };
