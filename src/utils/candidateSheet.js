import ExcelJS from "exceljs";

// ** the client's candidate sheet ("sample-batch-file.csv"): column header -> Student field, in the client's order.
// ** fromBatch: filled from the batch when the cell is empty (a batch runs one course at one centre)
export const CANDIDATE_COLUMNS = [
  { header: "Candidate MPR ID", field: "MPR_Id" },
  { header: "Candidate SNA ID", field: "SNA_Id" },
  { header: "Candidate Name", field: "name" },
  { header: "Father Name", field: "fathername" },
  { header: "Mother Name", field: "mothername" },
  { header: "Date of Birth", field: "dob", type: "date" },
  { header: "Gender", field: "gender" },
  { header: "Religion", field: "religion" },
  { header: "Category", field: "category" },
  { header: "Nationality", field: "nationality" },
  { header: "General Qualification", field: "generalqualification" },
  { header: "Address", field: "address" },
  { header: "State", field: "state" },
  { header: "District", field: "district" },
  { header: "City", field: "city" },
  { header: "Pincode", field: "pincode" },
  { header: "Mobile No", field: "mobile" },
  { header: "Email Id", field: "email" },
  { header: "Sector Name", field: "sector_name", fromBatch: true },
  { header: "Sector Code", field: "sectorCode" },
  { header: "Course Name", field: "course", fromBatch: true },
  { header: "Course Code", field: "courseCode", fromBatch: true },
  { header: "Adhar/Passport No", field: "uid" },
  { header: "Class Room Training Start Date", field: "traininstartdate", type: "date", fromBatch: true },
  { header: "Class Room Training End Date", field: "trainingenddate", type: "date", fromBatch: true },
  { header: "No of Training Hours", field: "trainingHours", type: "number", fromBatch: true },
  { header: "No of OJT Hours", field: "ojtHours", type: "number" },
  { header: "Total No of Hours", field: "totalhours", type: "number", fromBatch: true },
  { header: "Total No of Days", field: "totaldays", type: "number", fromBatch: true },
];

const norm = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const COLUMN_BY_HEADER = new Map(CANDIDATE_COLUMNS.map((column) => [norm(column.header), column]));

// ** dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy, yyyy-mm-dd or an Excel date; null when it cannot be read
export function parseSheetDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value ?? "").trim();
  if (!text) return null;
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) return utc(+match[1], +match[2], +match[3]);
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) return utc(+match[3], +match[2], +match[1]);
  return null;
}
function utc(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

// ** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function xlsxRows(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(
      row.values.slice(1).map((value) => {
        if (!value || typeof value !== "object" || value instanceof Date) return value;
        if ("result" in value) return value.result;
        if ("text" in value) return value.text;
        if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join("");
        return value;
      })
    );
  });
  return rows;
}

// ** the sheet's candidate rows as { row (1-based line in the file), values: { field: raw value } }; blank rows are skipped.
// ** throws with the missing headers when the first row is not the client's header row
export async function readCandidateSheet(buffer, filename) {
  const csv = /\.csv$/i.test(filename ?? "");
  const table = csv ? parseCsv(buffer.toString("utf8").replace(/^﻿/, "")) : await xlsxRows(buffer);
  const headerIndex = table.findIndex((cells) => cells.some((cell) => COLUMN_BY_HEADER.has(norm(cell))));
  if (headerIndex < 0) return { rows: [], missing: CANDIDATE_COLUMNS.filter((c) => !c.fromBatch).map((c) => c.header) };
  const header = table[headerIndex].map((cell) => COLUMN_BY_HEADER.get(norm(cell)) ?? null);
  const present = new Set(header.filter(Boolean).map((column) => column.field));
  const missing = CANDIDATE_COLUMNS.filter((column) => !column.fromBatch && !present.has(column.field)).map((column) => column.header);
  const rows = [];
  table.slice(headerIndex + 1).forEach((cells, offset) => {
    const values = {};
    header.forEach((column, index) => {
      if (column) values[column.field] = cells[index];
    });
    if (Object.values(values).some((value) => String(value ?? "").trim() !== "")) rows.push({ row: headerIndex + offset + 2, values });
  });
  return { rows, missing };
}
