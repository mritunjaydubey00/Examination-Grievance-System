import { ANSWER_KEY_BRANCHES } from "../data/answerKeyBranches.js";
import { getAdmissionYear } from "./enrollment.js";

export function parseStudentRollNumber(rollNumber) {
  const normalized = String(rollNumber || "").trim().toUpperCase();
  if (!/^[A-Z]{4}\d{2}[A-Z]\d+/.test(normalized)) {
    return { branchCode: "", branchName: "", admissionYear: null };
  }

  const branchCode = normalized.slice(2, 4);
  const branch = ANSWER_KEY_BRANCHES[branchCode];
  if (!branch) {
    return { branchCode: "", branchName: "", admissionYear: null };
  }

  return {
    branchCode,
    branchName: branch.name,
    admissionYear: getAdmissionYear(normalized),
  };
}
