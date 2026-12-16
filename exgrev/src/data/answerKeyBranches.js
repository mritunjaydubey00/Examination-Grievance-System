import { getDepartmentByCode, getDepartmentLabel } from "../department.js";

export const ANSWER_KEY_BRANCHES = {
  CB: { name: "Computer Science & Engineering", departmentCode: "CSE" },
  CC: { name: "Computer Science and Technology", departmentCode: "CCST" },
  CD: { name: "Computer Science & Design", departmentCode: "CSE" },
  CE: { name: "Civil Engineering", departmentCode: "CV" },
  CG: { name: "Computer Science & Engineering", departmentCode: "CSE" },
  CH: { name: "Chemical Engineering", departmentCode: "CHE" },
  CS: { name: "Computer Science & Engineering", departmentCode: "CSE" },
  EC: { name: "Electronics and Communication Engineering", departmentCode: "ECE" },
  EE: { name: "Electrical Engineering", departmentCode: "EL" },
  EI: { name: "Electronics Engineering", departmentCode: "ECE" },
  ET: { name: "Electronics and Telecommunications Engineering", departmentCode: "ECE" },
  IT: { name: "Information Technology", departmentCode: "IT" },
  AI: { name: "Artificial Intelligence", departmentCode: "AI" },
  AM: { name: "Artificial Intelligence & Machine Learning", departmentCode: "AI" },
  AD: { name: "Artificial Intelligence & Data Science", departmentCode: "AI" },
  AR: {
    name: "Information Technology (Artificial Intelligence and Robotics)",
    departmentCode: "AI",
  },
  MC: { name: "Mathematics & Computing", departmentCode: "MAC" },
  ME: { name: "Mechanical Engineering", departmentCode: "MECH" },
  IO: { name: "Internet of Things (IoT)", departmentCode: "IOT" },
  PE: { name: "Electrical and Computer Engineering", departmentCode: "IOT" },
};

function getCanonicalDepartment(value) {
  const department = getDepartmentLabel(value);
  return department === "Unknown" ? "" : department;
}

export function getAnswerKeyDepartments() {
  return [...new Set(
    Object.values(ANSWER_KEY_BRANCHES)
      .map(({ departmentCode }) => getDepartmentByCode(departmentCode))
      .filter(Boolean),
  )].sort();
}

export function getAnswerKeyBranchesForDepartment(department) {
  const canonicalDepartment = getCanonicalDepartment(department);
  if (!canonicalDepartment) return [];

  return Object.entries(ANSWER_KEY_BRANCHES)
    .filter(([, branch]) =>
      getDepartmentByCode(branch.departmentCode) === canonicalDepartment
    )
    .map(([code, branch]) => ({ code, name: branch.name }));
}
