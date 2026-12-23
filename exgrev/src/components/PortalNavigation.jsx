import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../lib/supabase.js";
import { listInAppNotifications } from "../services/grievanceService.js";
import {
  deletePortalContent,
  listPortalContent,
  savePortalContent,
  setPortalContentActive,
} from "../services/portalContentService.js";
import {
  getDepartmentBranchOptions,
  getDepartmentLabel,
} from "../department.js";
import "./PortalNavigation.css";

const grievanceLinks = {
  student: ["Add New", "Your Grievances"],
  faculty: ["All Grievances", "Active Grievances", "Resolved Grievances"],
  "exam-cell": [
    "All Grievances",
    "Active Grievances",
    "Resolved Grievances",
  ],
};

const NOTICE_CATEGORIES = [
  "Time Table of Major Exams",
  "Time Table of Central Quiz",
  "Marks Display",
  "Result Declared",
  "Any Other",
];
const GUIDELINE_CATEGORIES = [
  "Conduction of Exam",
  "Do's and Don'ts while Exam",
  "MOOC Course Visible",
];
const CONTENT_AUDIENCES = [
  { value: "students", label: "Only students" },
  { value: "faculty", label: "Only faculties" },
  { value: "both", label: "Both students and faculty" },
];
const STUDY_YEARS = [1, 2, 3, 4];

function getMonthInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function PortalSidePanel({
  role,
  activePage,
  onNavigate,
  onLogout,
  mobileMenuTarget,
}) {
  const [grievancesExpanded, setGrievancesExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarRef = useRef(null);
  const mobileNavigationRef = useRef(null);
  const menuButtonRef = useRef(null);
  const links = grievanceLinks[role];

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    function closeMenuOnOutsideClick(event) {
      if (
        !sidebarRef.current?.contains(event.target) &&
        !mobileNavigationRef.current?.contains(event.target)
      ) {
        setMobileMenuOpen(false);
      }
    }

    function closeMenuOnEscape(event) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeMenuOnOutsideClick);
    document.addEventListener("keydown", closeMenuOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenuOnOutsideClick);
      document.removeEventListener("keydown", closeMenuOnEscape);
    };
  }, [mobileMenuOpen]);

  function renderNavigation() {
    return (
      <>
        <button
          type="button"
          className={`portal-nav-link${activePage === "Dashboard" ? " is-active" : ""}`}
          onClick={() => navigateTo("Dashboard")}
        >
          Dashboard
        </button>
        <button
          type="button"
          className={`portal-nav-link${links.includes(activePage) ? " is-active" : ""}`}
          aria-expanded={grievancesExpanded}
          onClick={() => setGrievancesExpanded((expanded) => !expanded)}
        >
          <span>Grievances</span>
          <span className="portal-nav-chevron" aria-hidden="true">
            {grievancesExpanded ? "−" : "+"}
          </span>
        </button>
        {grievancesExpanded && (
          <div className="portal-subnav">
            {links.map((link) => (
              <button
                type="button"
                key={link}
                className={`portal-nav-link portal-subnav-link${activePage === link ? " is-active" : ""}`}
                onClick={() => navigateTo(link)}
              >
                {link}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={`portal-nav-link${activePage === "Answer Keys" ? " is-active" : ""}`}
          onClick={() => navigateTo("Answer Keys")}
        >
          Answer Keys
        </button>
        {["Guidelines", "Profile", "Notice Board"].map((item) => (
          <button
            type="button"
            key={item}
            className={`portal-nav-link${activePage === item ? " is-active" : ""}`}
            onClick={() => navigateTo(item)}
          >
            {item}
          </button>
        ))}
        <button
          type="button"
          className="portal-nav-link"
          onClick={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
        >
          Logout
        </button>
      </>
    );
  }

  function navigateTo(page) {
    onNavigate(page);
    setMobileMenuOpen(false);
    if (window.matchMedia("(max-width: 680px)").matches) {
      menuButtonRef.current?.focus();
    }
  }

  return (
    <>
      <aside
        ref={sidebarRef}
        className="portal-sidebar"
        aria-label="Portal navigation"
      >
        <nav>{renderNavigation()}</nav>
      </aside>
      {mobileMenuTarget &&
        createPortal(
          <div
            ref={mobileNavigationRef}
            className={`portal-mobile-navigation${mobileMenuOpen ? " is-open" : ""}`}
          >
            <button
              ref={menuButtonRef}
              type="button"
              className="portal-mobile-menu-toggle"
              aria-expanded={mobileMenuOpen}
              aria-controls="portal-navigation-menu"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <span className="portal-mobile-menu-icon" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Menu
            </button>
            <nav id="portal-navigation-menu">{renderNavigation()}</nav>
          </div>,
          mobileMenuTarget,
        )}
    </>
  );
}

function PortalDashboard({
  role,
  metrics,
  onMetricClick,
  onAddGrievance,
  userId,
}) {
  const [dashboardNotices, setDashboardNotices] = useState([]);
  const [dashboardGuidelines, setDashboardGuidelines] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [contentError, setContentError] = useState("");
  const [notificationError, setNotificationError] = useState("");
  const audienceLabel =
    role === "student"
      ? "Your grievance overview"
      : role === "faculty"
        ? "Grievances received from the Examination Cell"
        : "Overall grievance overview";
  const contentAudience =
    role === "student"
      ? "students"
      : role === "faculty"
        ? "faculty"
        : undefined;

  const loadDashboardContent = useCallback(async () => {
    try {
      const [notices, guidelines] = await Promise.all([
        listPortalContent("notices", { limit: 3, audience: contentAudience }),
        listPortalContent("guidelines", { limit: 3, audience: contentAudience }),
      ]);
      setDashboardNotices(notices);
      setDashboardGuidelines(guidelines);
      setContentError("");
    } catch (error) {
      setContentError(error.message || "Could not load notices and guidelines.");
    }
  }, [contentAudience]);

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    try {
      setNotifications(await listInAppNotifications(userId));
      setNotificationError("");
    } catch (error) {
      setNotificationError(error.message || "Could not load notifications.");
    }
  }, [userId]);

  useEffect(() => {
    loadDashboardContent();
    const channel = supabase
      .channel(`portal-content-${role}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notices" },
        loadDashboardContent,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "guidelines" },
        loadDashboardContent,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDashboardContent, role]);

  useEffect(() => {
    if (!userId) return undefined;
    loadNotifications();
    const channel = supabase
      .channel(`portal-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "in_app_notifications",
          filter: `recipient_user_id=eq.${userId}`,
        },
        loadNotifications,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadNotifications, userId]);

  return (
    <section className="portal-dashboard" aria-label="Dashboard">
      <div className="portal-section-heading">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h3>{audienceLabel}</h3>
        </div>
        {role === "student" && onAddGrievance && (
          <button
            type="button"
            className="portal-dashboard-action"
            onClick={onAddGrievance}
          >
            + Submit a grievance
          </button>
        )}
      </div>
      <section className="admin-stats portal-stats" aria-label={audienceLabel}>
        {metrics.map((metric) =>
          onMetricClick ? (
            <button
              type="button"
              className={`admin-stat admin-stat-${metric.tone} portal-stat-button`}
              key={metric.label}
              onClick={() => onMetricClick(metric.key)}
            >
              <span className="admin-stat-indicator" aria-hidden="true" />
              <div>
                <p>{metric.label}</p>
                <strong>{metric.value}</strong>
              </div>
            </button>
          ) : (
            <article
              className={`admin-stat admin-stat-${metric.tone}`}
              key={metric.label}
            >
              <span className="admin-stat-indicator" aria-hidden="true" />
              <div>
                <p>{metric.label}</p>
                <strong>{metric.value}</strong>
              </div>
            </article>
          ),
        )}
      </section>
      <div className="portal-dashboard-sections">
        <section className="portal-info-card" aria-labelledby="dashboard-notices">
          <div className="portal-card-heading">
            <div>
              <p className="eyebrow">Updates</p>
              <h3 id="dashboard-notices">Notice Board</h3>
            </div>
          </div>
          <PortalContentPreview
            items={dashboardNotices}
            error={contentError}
            empty="No notices yet."
          />
        </section>
        <section className="portal-info-card" aria-labelledby="dashboard-guidelines">
          <div className="portal-card-heading">
            <div>
              <p className="eyebrow">Reference</p>
              <h3 id="dashboard-guidelines">Guidelines</h3>
            </div>
          </div>
          <PortalContentPreview
            items={dashboardGuidelines}
            error={contentError}
            empty="No guidelines yet."
          />
        </section>
        <section className="portal-info-card" aria-labelledby="dashboard-notifications">
          <div className="portal-card-heading">
            <div>
              <p className="eyebrow">Updates</p>
              <h3 id="dashboard-notifications">Notifications</h3>
            </div>
          </div>
          {notificationError ? (
            <p className="portal-content-error" role="alert">
              {notificationError}
            </p>
          ) : notifications.length ? (
            <ul className="portal-notification-list">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <strong>{notification.title}</strong>
                  <p>{notification.content}</p>
                  <time dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="portal-placeholder-message">No notifications yet.</p>
          )}
        </section>
      </div>
    </section>
  );
}

function PortalContentPreview({ items, error, empty }) {
  if (error) {
    return (
      <p className="portal-content-error" role="alert">
        {error}
      </p>
    );
  }
  if (!items.length) {
    return <p className="portal-placeholder-message">{empty}</p>;
  }
  return (
    <ul className="portal-placeholder-list">
      {items.map((item) => (
        <li key={item.id}>
          <strong>{item.title}</strong>
          <p>{item.content}</p>
          {item.attachment_signed_url && (
            <a href={item.attachment_signed_url} target="_blank" rel="noreferrer">
              {item.attachment_name || "View attachment"}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function getLocalDateTimeValue(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function PortalPlaceholderPage({
  page,
  canEditContent,
  userId,
  audience,
  showGuidelineFilters = false,
}) {
  const isGuidelines = page === "Guidelines";
  const isNoticeBoard = page === "Notice Board";
  const kind = isGuidelines ? "guidelines" : "notices";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [contentAudience, setContentAudience] = useState("both");
  const [noticeYears, setNoticeYears] = useState([]);
  const [noticeDepartments, setNoticeDepartments] = useState([]);
  const [allNoticeYears, setAllNoticeYears] = useState(true);
  const [allNoticeDepartments, setAllNoticeDepartments] = useState(true);
  const [noticeFilters, setNoticeFilters] = useState({
    category: "",
    month: "",
    referenceNumber: "",
  });
  const [guidelineFilters, setGuidelineFilters] = useState({
    category: "",
    month: "",
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems(
        await listPortalContent(kind, {
          includeInactive: canEditContent,
          audience: canEditContent ? undefined : audience,
        }),
      );
      setError("");
    } catch (loadError) {
      setError(loadError.message || `Could not load ${kind}.`);
    } finally {
      setLoading(false);
    }
  }, [audience, canEditContent, kind]);

  useEffect(() => {
    if (isGuidelines || isNoticeBoard) refresh();
  }, [isGuidelines, isNoticeBoard, refresh]);

  if (!isGuidelines && !isNoticeBoard) return null;

  const localDateTimeValue = getLocalDateTimeValue(editingItem?.expires_at);
  const departmentOptions = getDepartmentBranchOptions();
  const allDepartmentCodes = departmentOptions.map(
    ({ departmentCode }) => departmentCode,
  );
  const allDepartmentsSelected = allNoticeDepartments ||
    (noticeDepartments.length === allDepartmentCodes.length &&
      allDepartmentCodes.every((code) => noticeDepartments.includes(code)));
  const allYearsSelected = allNoticeYears ||
    (noticeYears.length === STUDY_YEARS.length &&
      STUDY_YEARS.every((year) => noticeYears.includes(year)));
  const visibleItems = isNoticeBoard && canEditContent
    ? items.filter((item) => {
      const referenceNumber = noticeFilters.referenceNumber.trim().toLowerCase();
      return (
        (!noticeFilters.category || item.category === noticeFilters.category) &&
        (!noticeFilters.month ||
          getMonthInputValue(item.created_at) === noticeFilters.month) &&
        (!referenceNumber ||
          String(item.reference_number || "").toLowerCase().includes(referenceNumber))
      );
    })
    : isGuidelines && showGuidelineFilters
      ? items.filter((item) =>
        (!guidelineFilters.category ||
          item.category === guidelineFilters.category) &&
        (!guidelineFilters.month ||
          getMonthInputValue(item.created_at) === guidelineFilters.month),
      )
      : items;

  function startEditing(item = null) {
    const targetYears = (item?.target_years || [])
      .map(Number)
      .filter((year) => STUDY_YEARS.includes(year));
    setEditingItem(item);
    setContentAudience(
      CONTENT_AUDIENCES.some(({ value }) => value === item?.target_audience)
        ? item.target_audience
        : "both",
    );
    setNoticeYears(targetYears);
    setNoticeDepartments(item?.target_departments || []);
    setAllNoticeYears(!targetYears.length);
    setAllNoticeDepartments(!(item?.target_departments || []).length);
    setFormOpen(true);
    setError("");
  }

  function toggleNoticeYear(year, checked) {
    const selectedYears = allNoticeYears ? [] : noticeYears;
    setNoticeYears(
      checked
        ? [...new Set([...selectedYears, year])]
        : selectedYears.filter((selectedYear) => selectedYear !== year),
    );
    setAllNoticeYears(false);
  }

  function toggleNoticeDepartment(departmentCode, checked) {
    const selectedDepartments = allNoticeDepartments ? [] : noticeDepartments;
    const nextDepartments = checked
      ? [...new Set([...selectedDepartments, departmentCode])]
      : selectedDepartments.filter((value) => value !== departmentCode);
    setNoticeDepartments(nextDepartments);
    setAllNoticeDepartments(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isNoticeBoard && !allDepartmentsSelected && !noticeDepartments.length) {
      setError("Select at least one department or choose All Departments.");
      return;
    }
    if (isNoticeBoard && !allYearsSelected && !noticeYears.length) {
      setError("Select at least one year or choose All Years.");
      return;
    }
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const file = form.get("attachment");
    try {
      await savePortalContent({
        kind,
        id: editingItem?.id,
        userId,
        title: form.get("title"),
        referenceNumber: form.get("reference_number"),
        category: form.get("category"),
        content: form.get("content"),
        audience: contentAudience,
        isActive: form.get("is_active") === "on",
        expiresAt: form.get("expires_at"),
        file: file?.size ? file : null,
        targetYears: allYearsSelected ? [] : noticeYears,
        targetDepartments: allDepartmentsSelected ? [] : noticeDepartments,
        targetBranches: [],
      });
      setFormOpen(false);
      setEditingItem(null);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || `Could not save ${kind}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleActiveToggle(item) {
    try {
      await setPortalContentActive(kind, item.id, !item.is_active);
      await refresh();
    } catch (changeError) {
      setError(changeError.message || "Could not update visibility.");
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) {
      return;
    }
    try {
      await deletePortalContent(kind, item);
      await refresh();
    } catch (deleteError) {
      setError(deleteError.message || `Could not delete ${kind}.`);
    }
  }

  return (
    <section className="portal-placeholder-page portal-content-page">
      <div className="portal-section-heading">
        <div>
          <p className="eyebrow">Portal</p>
          <h3>{page}</h3>
          <p>
            {isGuidelines
              ? "Published guidance for students and staff."
              : "Important examination and grievance announcements."}
          </p>
        </div>
        {canEditContent && (
          <button
            type="button"
            className="portal-add-button"
            onClick={() => startEditing()}
          >
            Add New
          </button>
        )}
      </div>
      {error && (
        <p className="portal-content-error" role="alert">
          {error}
        </p>
      )}
      {formOpen && (
        <form
          className="portal-info-card portal-content-form"
          onSubmit={handleSubmit}
        >
          <h4>
            {editingItem ? "Edit" : "Add"}{" "}
            {isGuidelines ? "guideline" : "notice"}
          </h4>
          {isNoticeBoard && (
            <>
              <label>
                Notice Reference Number
                <input
                  name="reference_number"
                  type="text"
                  maxLength="100"
                  defaultValue={editingItem?.reference_number || ""}
                />
              </label>
              <label>
                Category
                <select
                  name="category"
                  required
                  defaultValue={editingItem?.category || ""}
                >
                  <option value="">Select category</option>
                  {NOTICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {isGuidelines && (
            <label>
              Category
              <select
                name="category"
                required
                defaultValue={editingItem?.category || ""}
              >
                <option value="">Select category</option>
                {GUIDELINE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Title
            <input
              name="title"
              type="text"
              maxLength="200"
              required
              defaultValue={editingItem?.title || ""}
            />
          </label>
          <label>
            Content
            <textarea
              name="content"
              rows="5"
              required
              defaultValue={editingItem?.content || ""}
            />
          </label>
          {isNoticeBoard && (
            <label>
              Expiration (optional)
              <input
                name="expires_at"
                type="datetime-local"
                defaultValue={localDateTimeValue}
              />
            </label>
          )}
          {isNoticeBoard && (
            <div
              className="portal-content-audience"
              role="group"
              aria-labelledby="notice-audience-heading"
            >
              <p className="portal-content-audience-heading" id="notice-audience-heading">
                Audience
              </p>
              <div className="portal-content-audience-group">
                <p>Departments</p>
                <div className="portal-content-audience-options">
                  <label className="portal-content-audience-option">
                    <input
                      type="checkbox"
                      checked={allDepartmentsSelected}
                      name="all_departments"
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setAllNoticeDepartments(checked);
                        setNoticeDepartments([]);
                      }}
                    />
                    All Departments
                  </label>
                  {departmentOptions.map(({ department, departmentCode }) => (
                    <label
                      className="portal-content-audience-option"
                      key={departmentCode}
                    >
                      <input
                        type="checkbox"
                        name="target_departments"
                        checked={noticeDepartments.includes(departmentCode)}
                        onChange={(event) =>
                          toggleNoticeDepartment(
                            departmentCode,
                            event.currentTarget.checked,
                          )
                        }
                      />
                      {department}
                    </label>
                  ))}
                </div>
              </div>
              <div className="portal-content-audience-group">
                <p>Years</p>
                <div className="portal-content-audience-options">
                  <label className="portal-content-audience-option">
                    <input
                      type="checkbox"
                      checked={allYearsSelected}
                      name="all_years"
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setAllNoticeYears(checked);
                        setNoticeYears([]);
                      }}
                    />
                    All Years
                  </label>
                  {STUDY_YEARS.map((year) => (
                    <label
                      className="portal-content-audience-option"
                      key={year}
                    >
                      <input
                        type="checkbox"
                        name="target_years"
                        checked={noticeYears.includes(year)}
                        onChange={(event) =>
                          toggleNoticeYear(year, event.currentTarget.checked)
                        }
                      />
                      {year}{year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th"} year
                    </label>
                  ))}
                </div>
              </div>
              <p className="portal-content-audience-preview">
                Visible to: {!allYearsSelected && noticeYears.length
                  ? noticeYears.map((year) => `${year}${year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th"} year`).join(" & ")
                  : "All years"} · {!allDepartmentsSelected && noticeDepartments.length
                  ? noticeDepartments.map(getDepartmentLabel).join(", ")
                  : "All departments"}
              </p>
            </div>
          )}
          <label>
            Attachment (optional PDF or image)
            <input
              name="attachment"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
            />
            {editingItem?.attachment_signed_url && (
              <a
                href={editingItem.attachment_signed_url}
                target="_blank"
                rel="noreferrer"
              >
                Current attachment: {editingItem.attachment_name || "View"}
              </a>
            )}
          </label>
          <div
            className="portal-content-audience portal-content-visibility"
            role="group"
            aria-labelledby="portal-content-visibility-heading"
          >
            <p
              className="portal-content-audience-heading"
              id="portal-content-visibility-heading"
            >
              Visible to
            </p>
            <div className="portal-content-audience-options portal-content-visibility-options">
              {CONTENT_AUDIENCES.map(({ value, label }) => (
                <label
                  className="portal-content-audience-option"
                  key={value}
                >
                  <input
                    type="checkbox"
                    name="target_audience"
                    value={value}
                    checked={contentAudience === value}
                    onChange={(event) => {
                      if (event.currentTarget.checked) {
                        setContentAudience(value);
                      }
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <label className="portal-content-active-toggle">
            <input
              name="is_active"
              type="checkbox"
              defaultChecked={editingItem?.is_active ?? true}
            />
            Active on portal
          </label>
          <div className="profile-actions">
            <button
              type="button"
              className="profile-secondary-button"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="portal-add-button"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
      {!loading && isGuidelines && showGuidelineFilters && (
        <div className="portal-content-guidelines-filter-bar" role="search">
          <label className="portal-content-guidelines-filter-field">
            <span>Filter by category</span>
            <select
              value={guidelineFilters.category}
              onChange={(event) => {
                const category = event.currentTarget.value;
                setGuidelineFilters((current) => ({
                  ...current,
                  category,
                }));
              }}
            >
              <option value="">All Categories</option>
              {GUIDELINE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="portal-content-guidelines-filter-field">
            <span>Filter by month</span>
            <input
              type="month"
              value={guidelineFilters.month}
              onChange={(event) => {
                const month = event.currentTarget.value;
                setGuidelineFilters((current) => ({
                  ...current,
                  month,
                }));
              }}
            />
          </label>
        </div>
      )}
      {loading ? (
        <p className="portal-placeholder-message" role="status">
          Loading {kind}…
        </p>
      ) : items.length ? (
        <div className="portal-content-items">
          {isNoticeBoard && canEditContent && (
            <div className="admin-toolbar portal-notice-filter-bar" role="search">
              <label className="admin-filter-field">
                <span className="visually-hidden">Filter notices by category</span>
                <select
                  value={noticeFilters.category}
                  onChange={(event) => {
                    const category = event.currentTarget.value;
                    setNoticeFilters((current) => ({
                      ...current,
                      category,
                    }));
                  }}
                >
                  <option value="">All categories</option>
                  {NOTICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-filter-field">
                <span className="visually-hidden">Filter notices by month</span>
                <input
                  type="month"
                  value={noticeFilters.month}
                  onChange={(event) => {
                    const month = event.currentTarget.value;
                    setNoticeFilters((current) => ({
                      ...current,
                      month,
                    }));
                  }}
                />
              </label>
              <label className="admin-search-field">
                <span className="visually-hidden">Search by reference number</span>
                <input
                  type="search"
                  placeholder="Search by Reference Number"
                  value={noticeFilters.referenceNumber}
                  onChange={(event) => {
                    const referenceNumber = event.currentTarget.value;
                    setNoticeFilters((current) => ({
                      ...current,
                      referenceNumber,
                    }));
                  }}
                />
              </label>
            </div>
          )}
          {isNoticeBoard && canEditContent && (
            <p className="admin-filter-result-count">
              {visibleItems.length} matching notices
            </p>
          )}
          {visibleItems.length ? visibleItems.map((item) => (
            <article className="portal-info-card" key={item.id}>
              <div className="portal-content-item-heading">
                <div>
                  <h4>{item.title}</h4>
                  <small>
                    {isNoticeBoard && item.reference_number
                      ? `Reference: ${item.reference_number} · `
                      : ""}
                    {isNoticeBoard && item.category
                      ? `${item.category} · `
                      : ""}
                    {new Date(item.created_at).toLocaleString()}
                  </small>
                </div>
                {!item.is_active && (
                  <span className="portal-content-hidden">Hidden</span>
                )}
              </div>
              <p>{item.content}</p>
              {item.attachment_signed_url && (
                <a
                  href={item.attachment_signed_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.attachment_name || "View attachment"}
                </a>
              )}
              {canEditContent && (
                <div className="profile-actions">
                  <button
                    type="button"
                    className="profile-secondary-button"
                    onClick={() => startEditing(item)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="profile-secondary-button"
                    onClick={() => handleActiveToggle(item)}
                  >
                    {item.is_active ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    className="profile-secondary-button"
                    onClick={() => handleDelete(item)}
                  >
                    Delete
                  </button>
                </div>
              )}
            </article>
          )) : (
            <p className="portal-placeholder-message">
              {isNoticeBoard
                ? "No notices match these filters."
                : "No guidelines match these filters."}
            </p>
          )}
        </div>
      ) : !error ? (
        <div className="portal-info-card">
          <p className="portal-placeholder-message">
            No {isGuidelines ? "guidelines" : "notices"} yet.
          </p>
        </div>
      ) : null}
    </section>
  );
}

export { PortalDashboard, PortalPlaceholderPage, PortalSidePanel };
