import assert from "node:assert/strict";
import test from "node:test";
import {
  getAnswerKeyBranchesForDepartment,
  getAnswerKeyDepartments,
} from "../data/answerKeyBranches.js";
import { parseStudentRollNumber } from "./studentIdentity.js";

test("answer-key identity parses the enrollment branch and admission year", () => {
  assert.deepEqual(parseStudentRollNumber("BTCB25O1116"), {
    branchCode: "CB",
    branchName: "Computer Science & Engineering",
    admissionYear: 2025,
  });
});

test("answer-key identity rejects malformed and unknown enrollment branches", () => {
  assert.deepEqual(parseStudentRollNumber("not-a-roll-number"), {
    branchCode: "",
    branchName: "",
    admissionYear: null,
  });
  assert.deepEqual(parseStudentRollNumber("BTZZ25O1116"), {
    branchCode: "",
    branchName: "",
    admissionYear: null,
  });
});

test("answer-key branches use the application's canonical departments", () => {
  assert.ok(getAnswerKeyDepartments().includes(
    "Centre for Computer Science and Technology",
  ));
  assert.deepEqual(
    getAnswerKeyBranchesForDepartment("CSE").map(({ code }) => code),
    ["CB", "CD", "CG", "CS"],
  );
  assert.deepEqual(
    getAnswerKeyBranchesForDepartment("CCST").map(({ code }) => code),
    ["CC"],
  );
  assert.deepEqual(getAnswerKeyBranchesForDepartment("unknown"), []);
});
