import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAnswerKeyBranchesForDepartment,
  getAnswerKeyDepartments,
} from "../../data/answerKeyBranches.js";
import {
  getAdmissionYearForStudyYear,
} from "../../lib/enrollment.js";
import { getDepartmentLabel } from "../../department.js";
import {
  listAnswerKeysForStaff,
  saveAnswerKey,
  setAnswerKeyPublished,
  updateAnswerKey,
} from "../../services/answerKeyService.js";
import "./AnswerKeys.css";

const YEAR_LEVELS = [
  { value: "1", label: "1st year" },
  { value: "2", label: "2nd year" },
  { value: "3", label: "3rd year" },
  { value: "4", label: "4th year" },
];

function getAcademicYearStart(date = new Date()) {
  return date.getFullYear() - (date.getMonth() < 7 ? 1 : 0);
}

function admissionYearForLevel(yearLevel, academicYearStart) {
  if (yearLevel.startsWith("cohort:")) {
    const year = Number(yearLevel.slice("cohort:".length));
    return Number.isInteger(year) ? year : null;
  }
  return getAdmissionYearForStudyYear(Number(yearLevel), new Date(
    academicYearStart,
    7,
    1,
  ));
}

function yearLevelForAdmissionYear(admissionYear, academicYearStart) {
  const level = academicYearStart - Number(admissionYear) + 1;
  return level >= 1 && level <= YEAR_LEVELS.length
    ? String(level)
    : `cohort:${admissionYear}`;
}

function makeEmptyForm(department = "") {
  return {
    subjectCode: "",
    subjectName: "",
    department,
    yearLevel: "",
    branchCode: "",
    semester: "",
    title: "",
    driveUrl: "",
  };
}

function AnswerKeyManager({ session }) {
  const isTeachingStaff = session.role === "teaching staff";
  const department = getDepartmentLabel(session.department);
  const academicYearStart = getAcademicYearStart();
  const [answerKeys, setAnswerKeys] = useState([]);
  const [form, setForm] = useState(() =>
    makeEmptyForm(isTeachingStaff && department !== "Unknown" ? department : ""),
  );
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const rows = await listAnswerKeysForStaff();
      setAnswerKeys(rows);
      setError("");
    } catch (loadError) {
      setError(loadError.message || "Could not load answer keys.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAnswerKeys() {
      try {
        const rows = await listAnswerKeysForStaff();
        if (active) {
          setAnswerKeys(rows);
          setError("");
        }
      } catch (loadError) {
        if (active) {
          setError(loadError.message || "Could not load answer keys.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAnswerKeys();
    return () => {
      active = false;
    };
  }, []);

  const departmentOptions = useMemo(() => getAnswerKeyDepartments(), []);
  const availableBranches = getAnswerKeyBranchesForDepartment(form.department);
  const cohortOptions = useMemo(() => {
    if (!form.yearLevel.startsWith("cohort:")) return [];
    return [Number(form.yearLevel.slice("cohort:".length))];
  }, [form.yearLevel]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "department" ? { branchCode: "" } : {}),
    }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(makeEmptyForm(
      isTeachingStaff && department !== "Unknown" ? department : "",
    ));
  }

  function beginEdit(answerKey) {
    setEditingId(answerKey.id);
    setForm({
      subjectCode: answerKey.subject_code,
      subjectName: answerKey.subject_name,
      department: answerKey.department,
      yearLevel: yearLevelForAdmissionYear(
        answerKey.admission_year,
        academicYearStart,
      ),
      branchCode: answerKey.branch_code,
      semester: answerKey.semester,
      title: answerKey.title,
      driveUrl: answerKey.drive_url,
    });
    setMessage("");
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    const selectedDepartment = String(form.department || "").trim();
    if (!selectedDepartment || !departmentOptions.includes(selectedDepartment)) {
      setError("Select a valid department.");
      setBusy(false);
      return;
    }
    if (isTeachingStaff && department === "Unknown") {
      setError("Your account has no recognised department. Contact the administrator.");
      setBusy(false);
      return;
    }
    if (
      isTeachingStaff &&
      selectedDepartment !== department
    ) {
      setError("You can only manage answer keys for your assigned department.");
      setBusy(false);
      return;
    }

    const admissionYear = admissionYearForLevel(
      form.yearLevel,
      academicYearStart,
    );
    if (!admissionYear) {
      setError("Select a valid student year.");
      setBusy(false);
      return;
    }

    const branch = availableBranches.find(
      ({ code }) => code === form.branchCode,
    );
    if (!branch) {
      setError("Select a valid branch for the chosen department.");
      setBusy(false);
      return;
    }

    const payload = {
      subjectCode: form.subjectCode,
      subjectName: form.subjectName,
      admissionYear,
      branchCode: branch.code,
      branchName: branch.name,
      department: selectedDepartment,
      semester: form.semester,
      title: form.title,
      driveUrl: form.driveUrl,
    };

    try {
      if (editingId) {
        await updateAnswerKey(editingId, payload);
        setMessage("Answer key details updated.");
      } else {
        await saveAnswerKey(payload);
        setMessage("Answer key published.");
      }
      resetForm();
      setLoading(true);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || "Could not save the answer key.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(answerKey) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await setAnswerKeyPublished(answerKey.id, !answerKey.is_published);
      setMessage(
        answerKey.is_published
          ? "Answer key hidden."
          : "Answer key published.",
      );
      setLoading(true);
      await refresh();
    } catch (toggleError) {
      setError(toggleError.message || "Could not change publication status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="answer-key-section" aria-labelledby="answer-key-manager-title">
      <div className="portal-section-heading">
        <div>
          <p className="eyebrow">Major semester exams</p>
          <h3 id="answer-key-manager-title">Answer key management</h3>
          <p>
            {isTeachingStaff
              ? department !== "Unknown"
                ? `Showing and publishing answer keys for ${department} only.`
                : "A recognised department must be assigned before you can manage answer keys."
              : "View and manage answer keys across all departments."}
          </p>
        </div>
      </div>

      {isTeachingStaff && department === "Unknown" ? (
        <p className="answer-key-message error" role="alert">
          No recognised department is assigned to your account. Contact the administrator.
        </p>
      ) : (
        <form className="answer-key-form" onSubmit={handleSubmit}>
          <div className="answer-key-form-heading">
            <h4>{editingId ? "Edit answer key details" : "Publish an answer key"}</h4>
            <p>
              {editingId
                ? "Update the subject details and link. Publication status is controlled separately."
                : "Add the subject details and Google Drive link for students."}
            </p>
          </div>
          <label>
            Subject code
            <input
              name="subjectCode"
              value={form.subjectCode}
              onChange={updateField}
              required
            />
          </label>
          <label>
            Subject name
            <input
              name="subjectName"
              value={form.subjectName}
              onChange={updateField}
              required
            />
          </label>
          <label>
            Department
            <select
              name="department"
              value={form.department}
              onChange={updateField}
              disabled={isTeachingStaff}
              required
            >
              <option value="">Select department</option>
              {departmentOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            Student year
            <select
              name="yearLevel"
              value={form.yearLevel}
              onChange={updateField}
              required
            >
              <option value="">Select year</option>
              {YEAR_LEVELS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
              {cohortOptions.map((year) => (
                <option key={year} value={`cohort:${year}`}>
                  Existing cohort - admission year {year}
                </option>
              ))}
            </select>
            {form.yearLevel && (
              <small>
                Admission year: {admissionYearForLevel(form.yearLevel, academicYearStart)}
              </small>
            )}
          </label>
          <label>
            Branch
            <select
              name="branchCode"
              value={form.branchCode}
              onChange={updateField}
              disabled={!form.department || !availableBranches.length}
              required
            >
              <option value="">
                {form.department ? "Select branch" : "Select department first"}
              </option>
              {availableBranches.map((branch) => (
                <option key={branch.code} value={branch.code}>
                  {branch.code} - {branch.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Semester
            <input
              name="semester"
              value={form.semester}
              onChange={updateField}
              placeholder="Semester 5"
              required
            />
          </label>
          <label>
            Card title
            <input
              name="title"
              value={form.title}
              onChange={updateField}
              required
            />
          </label>
          <label>
            Google Drive link
            <input
              name="driveUrl"
              type="url"
              value={form.driveUrl}
              onChange={updateField}
              placeholder="https://drive.google.com/..."
              required
            />
          </label>
          {message && <p className="answer-key-message" role="status">{message}</p>}
          <div className="answer-key-form-actions">
            {editingId && (
              <button
                type="button"
                className="portal-secondary-button"
                onClick={resetForm}
                disabled={busy}
              >
                Cancel
              </button>
            )}
            <button type="submit" className="submit-button" disabled={busy}>
              {busy ? "Saving..." : editingId ? "Save details" : "Publish answer key"}
            </button>
          </div>
        </form>
      )}

      {error && <p className="answer-key-message error" role="alert">{error}</p>}
      {loading && <p>Loading answer keys...</p>}
      {!loading && !error && answerKeys.length === 0 && (
        <p>No answer keys have been added.</p>
      )}
      <div className="answer-key-grid" aria-live="polite">
        {answerKeys.map((answerKey) => (
          <article className="answer-key-card" key={answerKey.id}>
            <div>
              <p>{answerKey.subject_code} / {answerKey.admission_year}</p>
              <h4>{answerKey.title}</h4>
              <p>{answerKey.subject_name}</p>
              <p>{answerKey.branch_name} / {answerKey.semester}</p>
              <span className={`answer-key-status${answerKey.is_published ? " published" : ""}`}>
                {answerKey.is_published ? "Published" : "Hidden"}
              </span>
            </div>
            <div className="answer-key-card-actions">
              <a href={answerKey.drive_url} target="_blank" rel="noopener noreferrer">
                Open Drive link
              </a>
              {(session.role === "examination cell" ||
                answerKey.uploaded_by === session.userId) && (
                <>
                  <button
                    type="button"
                    onClick={() => beginEdit(answerKey)}
                    disabled={busy}
                  >
                    Edit details
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePublished(answerKey)}
                    disabled={busy}
                  >
                    {answerKey.is_published ? "Hide" : "Publish"}
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default AnswerKeyManager;
