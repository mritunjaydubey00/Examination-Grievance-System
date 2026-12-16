import { useEffect, useMemo, useState } from "react";
import { listAnswerKeysForStudent } from "../../services/answerKeyService.js";
import { parseStudentRollNumber } from "../../lib/studentIdentity.js";
import "./AnswerKeys.css";

function StudentAnswerKeys({ session }) {
  const identity = useMemo(
    () => parseStudentRollNumber(session.userId),
    [session.userId],
  );
  const identityKey = `${session.userId}:${identity.branchCode}:${identity.admissionYear}`;
  const hasValidIdentity = Boolean(identity.branchCode && identity.admissionYear);
  const [result, setResult] = useState({
    identityKey: "",
    answerKeys: [],
    error: "",
  });
  const loading = hasValidIdentity && result.identityKey !== identityKey;
  const answerKeys = result.identityKey === identityKey ? result.answerKeys : [];
  const error = hasValidIdentity
    ? result.identityKey === identityKey
      ? result.error
      : ""
    : "Your role number does not contain a recognised branch and admission year.";

  useEffect(() => {
    let active = true;
    if (!hasValidIdentity) return undefined;
    listAnswerKeysForStudent(identity)
      .then((rows) => {
        if (active) {
          setResult({ identityKey, answerKeys: rows, error: "" });
        }
      })
      .catch((loadError) => {
        if (active) {
          setResult({
            identityKey,
            answerKeys: [],
            error: loadError.message || "Could not load answer keys.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [hasValidIdentity, identity, identityKey]);

  return (
    <section className="answer-key-section" aria-labelledby="student-answer-key-title">
      <div className="portal-section-heading">
        <div>
          <p className="eyebrow">Major semester exams</p>
          <h3 id="student-answer-key-title">Answer keys</h3>
          {identity.branchName && identity.admissionYear && (
            <p>{identity.branchName} / Admission year {identity.admissionYear}</p>
          )}
        </div>
      </div>

      {loading && <p>Loading answer keys...</p>}
      {error && <p className="answer-key-message error" role="alert">{error}</p>}
      {!loading && !error && answerKeys.length === 0 && (
        <p>No published answer keys are available for your branch and admission year.</p>
      )}
      <div className="answer-key-grid">
        {answerKeys.map((answerKey) => (
          <article className="answer-key-card" key={answerKey.id}>
            <div>
              <p>{answerKey.subject_code} / {answerKey.admission_year}</p>
              <h4>{answerKey.title}</h4>
              <p>{answerKey.subject_name}</p>
              <p>{answerKey.branch_name} / {answerKey.semester}</p>
            </div>
            <a href={answerKey.drive_url} target="_blank" rel="noopener noreferrer">
              Open answer key
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}

export default StudentAnswerKeys;
