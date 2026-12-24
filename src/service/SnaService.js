import Center from "../models/Center.js";
import TrainingPartner from "../models/TrainingPartner.model.js";
import SnaRepository from "../repository/SnaRepository.js";
import AppError from "../utils/AppError.js";
import { omit } from "../utils/fieldFilter.js";

// ** training partners that run (or applied for) a centre under this scheme in this state, with their centres
async function trainingPartnersOf(scheme, state) {
  const centres = await Center.find({ state, "schemes.schemeName": scheme }).select("name centerId state schemes trainingOrganizationId").lean();
  const byTp = new Map();
  for (const centre of centres) {
    const entry = centre.schemes.find((item) => item.schemeName === scheme);
    const key = String(centre.trainingOrganizationId);
    if (!byTp.has(key)) byTp.set(key, []);
    byTp.get(key).push({ _id: centre._id, name: centre.name, centerId: centre.centerId, approved: Boolean(entry?.approveStatus), rejected: Boolean(entry?.rejectStatus) });
  }
  if (!byTp.size) return [];
  const tps = await TrainingPartner.find({ _id: { $in: [...byTp.keys()] } })
    .select("organizationName tpCode organizationCategory scheme registeredOfficeEmail registeredOfficeMobile registeredOfficeAddress registeredOfficeCity registeredOfficeDist registeredOfficeState registeredOfficePin headOwnerName headOwnerMobile projectContactPersonName projectContactPersonMobile projectContactPersonEmail applicationStatus sector courses createdAt")
    .sort({ organizationName: 1 })
    .lean();
  return tps.map((tp) => ({ ...tp, centres: byTp.get(String(tp._id)) ?? [] }));
}

class SnaService {
  constructor() {
    this.snaRepository = new SnaRepository();
  }

  async create(data) {
    try {
      return await this.snaRepository.create(omit(data, ["_id", "role"]));
    } catch (error) {
      if (error.code === 11000) {
        throw AppError.conflict("SNA already exists with this email");
      }
      throw error;
    }
  }

  async login(email, password, scheme) {
    if (!email || !password) {
      throw new AppError("Email and password are required");
    }
    const sna = await this.snaRepository.findByEmail(email);
    if (!sna || !sna.checkPassword(password)) {
      throw AppError.unauthorized("Invalid email or password");
    }
    if (scheme && sna.scheme !== scheme) {
      throw AppError.unauthorized("unAuthorized login for this scheme");
    }
    return {
      data: sna,
      token: sna.generateJwt(),
    };
  }

  async getAllSna() {
    return this.snaRepository.getAll();
  }

  // ** an SNA sees the training partners of its own scheme and state (client, 2026-12-24); an admin names them
  async trainingPartners(user, query = {}) {
    const scheme = user.role === "SNA" ? user.scheme : query.scheme;
    const state = user.role === "SNA" ? user.state : query.state;
    if (!scheme || !state) throw new AppError("Please provide scheme and state");
    return trainingPartnersOf(String(scheme), String(state));
  }
}

export default SnaService;
