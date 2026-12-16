import { supabase } from "../lib/supabase.js";

export function validateGoogleDriveUrl(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    throw new Error("Enter a valid Google Drive link.");
  }

  const host = url.hostname.toLowerCase();
  if (
    !["drive.google.com", "docs.google.com"].includes(host) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error("Enter a valid Google Drive or Google Docs link.");
  }
  return url.toString();
}

export async function listAnswerKeysForStudent({ branchCode, admissionYear }) {
  const { data, error } = await supabase
    .from("answer_keys")
    .select("*")
    .eq("branch_code", branchCode)
    .eq("admission_year", admissionYear)
    .eq("is_published", true)
    .order("semester")
    .order("subject_code");
  if (error) throw error;
  return data || [];
}

export async function listAnswerKeysForStaff() {
  const { data, error } = await supabase
    .from("answer_keys")
    .select("*")
    .order("admission_year", { ascending: false })
    .order("semester")
    .order("subject_code");
  if (error) throw error;
  return data || [];
}

function normalizeAnswerKeyFields(answerKey) {
  return {
    target_subject_code: String(answerKey.subjectCode || "").trim().toUpperCase(),
    target_subject_name: String(answerKey.subjectName || "").trim(),
    target_admission_year: Number(answerKey.admissionYear),
    target_branch_code: String(answerKey.branchCode || "").trim().toUpperCase(),
    target_branch_name: String(answerKey.branchName || "").trim(),
    target_department: String(answerKey.department || "").trim(),
    target_semester: String(answerKey.semester || "").trim(),
    target_title: String(answerKey.title || "").trim(),
    target_drive_url: validateGoogleDriveUrl(answerKey.driveUrl),
  };
}

export async function saveAnswerKey(answerKey) {
  const { data, error } = await supabase.rpc(
    "publish_answer_key",
    normalizeAnswerKeyFields(answerKey),
  );
  if (error) throw error;
  return data;
}

export async function updateAnswerKey(id, answerKey) {
  const { data, error } = await supabase.rpc("update_answer_key", {
    target_answer_key_id: id,
    ...normalizeAnswerKeyFields(answerKey),
  });
  if (error) throw error;
  return data;
}

export async function setAnswerKeyPublished(id, isPublished) {
  const { data, error } = await supabase.rpc("set_answer_key_published", {
    target_answer_key_id: id,
    target_is_published: Boolean(isPublished),
  });
  if (error) throw error;
  return data;
}
