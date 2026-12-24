import { useCallback, useEffect, useState } from "react";
import TeachingStaffHeader from "../components/teachingStaff/TeachingStaffHeader.jsx";
import UserProfileSection from "../components/UserProfileSection.jsx";
import TeachingStaffWorkspace from "../components/teachingStaff/TeachingStaffWorkspace.jsx";
import TeachingStaffCaseDialog from "../components/teachingStaff/TeachingStaffCaseDialog.jsx";
import ToastNotice from "../components/ToastNotice.jsx";
import {
  PortalDashboard,
  PortalPlaceholderPage,
  PortalSidePanel,
} from "../components/PortalNavigation.jsx";
import {
  addGrievanceRemark,
  listAssignedGrievances,
} from "../services/grievanceService.js";
import GrievanceThreadPage from "./GrievanceThreadPage.jsx";
import { supabase } from "../lib/supabase.js";
import PortalLoading from "../components/PortalLoading.jsx";
import AnswerKeyManager from "../components/AnswerKeys/AnswerKeyManager.jsx";
import "./ExaminationCell.css";

function TeachingStaffPage({
  session,
  mobileMenuTarget,
  onLogout,
  onChangePassword,
}) {
  const [grievances, setGrievances] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [activeAction, setActiveAction] = useState(null);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("success");
  const [threadGrievanceId, setThreadGrievanceId] = useState(null);
  const [activePage, setActivePage] = useState("Dashboard");
  const [dashboardMetric, setDashboardMetric] = useState("");

  // listAssignedGrievances is scoped to the signed-in faculty member.
  const facultyMetrics = [
    { key: "total", label: "Total Received", value: grievances.length, tone: "teal" },
    {
      key: "active",
      label: "Active",
      value: grievances.filter(
        (grievance) =>
          grievance.status !== "Resolved" || grievance.resolution_pending,
      ).length,
      tone: "amber",
    },
    {
      key: "resolved",
      label: "Resolved",
      value: grievances.filter(
        (grievance) =>
          grievance.status === "Resolved" && !grievance.resolution_pending,
      ).length,
      tone: "green",
    },
    {
      key: "awaiting-response",
      label: "Awaiting Student Response",
      value: grievances.filter((grievance) => grievance.resolution_pending)
        .length,
      tone: "blue",
    },
  ];

  function showMetricGrievances(metric) {
    setDashboardMetric(metric);
    setStatusFilter("ALL");
    setActivePage(
      metric === "total"
        ? "All Grievances"
        : metric === "resolved"
          ? "Resolved Grievances"
          : "Active Grievances",
    );
  }

  const refresh = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const authUser = data.session?.user;
      const identities = [
        session.userId,
        authUser?.email,
        authUser?.app_metadata?.user_id,
      ];
      const rows = await listAssignedGrievances(identities);
      const enrichedRows = rows.map((row) => ({
        ...row,
        student_name: row.users?.["Full Name"] || row.student_user_id,
        branch: row.users?.Branch || "",
        student_department: row.users?.Department || "Not provided",
      }));
      setGrievances(enrichedRows);
    } catch (error) {
      setNoticeType("error");
      setNotice(error.message || "Could not load your assigned grievances.");
    } finally {
      setInitialLoading(false);
    }
  }, [session.userId]);

  useEffect(() => {
    refresh();
    const channel = supabase
      .channel(`teaching-staff-grievances-${session.userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "grievances" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "grievance_events" },
        refresh,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refresh, session.userId]);

  const filteredGrievances = grievances.filter((grievance) => {
    const searchMatches =
      !search ||
      [
        grievance.grievance_code,
        grievance.student_user_id,
        grievance.student_name,
        grievance.subject,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search.toLowerCase()),
      );
    const viewMatches = dashboardMetric
      ? dashboardMetric === "total" ||
        (dashboardMetric === "active" &&
          (grievance.status !== "Resolved" || grievance.resolution_pending)) ||
        (dashboardMetric === "resolved" &&
          grievance.status === "Resolved" &&
          !grievance.resolution_pending) ||
        (dashboardMetric === "awaiting-response" &&
          grievance.resolution_pending)
      : activePage === "Active Grievances"
        ? grievance.status !== "Resolved" || grievance.resolution_pending
        : activePage === "Resolved Grievances"
          ? grievance.status === "Resolved" && !grievance.resolution_pending
          : true;
    return (
      searchMatches &&
      viewMatches &&
      (statusFilter === "ALL" || grievance.status === statusFilter)
    );
  });

  async function handleSubmitRemark(notes) {
    try {
      await addGrievanceRemark({
        grievanceId: activeAction.grievance.id,
        notes,
      });
      setActiveAction(null);
      setNoticeType("success");
      setNotice("Remark sent to the student and Examination Cell.");
      await refresh();
    } catch (error) {
      setNoticeType("error");
      setNotice(error.message || "Could not send the remark.");
    }
  }

  if (initialLoading) {
    return <PortalLoading label="Loading your assigned grievances…" />;
  }

  if (threadGrievanceId) {
    return (
      <div className="student-page examination-cell-page portal-thread-shell">
        <div className="portal-layout">
          <PortalSidePanel
            role="faculty"
            userId={session.userId}
            mobileMenuTarget={mobileMenuTarget}
            activePage={activePage}
            onNavigate={(page) => {
              setThreadGrievanceId(null);
              setActivePage(page);
              setDashboardMetric("");
              setStatusFilter("ALL");
            }}
            onLogout={onLogout}
          />
          <div className="portal-content portal-thread-content">
            <GrievanceThreadPage
              grievanceId={threadGrievanceId}
              session={session}
              onBack={() => setThreadGrievanceId(null)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="student-page examination-cell-page">
      <TeachingStaffHeader session={session} />
      <div className="portal-layout">
        <PortalSidePanel
          role="faculty"
          mobileMenuTarget={mobileMenuTarget}
          activePage={activePage}
          onNavigate={(page) => {
            setActivePage(page);
            setDashboardMetric("");
            if (
              ["All Grievances", "Active Grievances", "Resolved Grievances"].includes(
                page,
              )
            ) {
              setStatusFilter("ALL");
            }
          }}
          onLogout={onLogout}
        />
        <div className="portal-content">
          {activePage === "Dashboard" && (
            <PortalDashboard
              role="faculty"
              userId={session.userId}
              metrics={facultyMetrics}
              canEditContent={false}
              onMetricClick={showMetricGrievances}
            />
          )}
          {["All Grievances", "Active Grievances", "Resolved Grievances"].includes(activePage) && (
            <TeachingStaffWorkspace
              grievances={filteredGrievances}
              search={search}
              onSearchChange={setSearch}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              onOpenGrievance={(grievance) =>
                setActiveAction({ grievance, mode: "view" })
              }
              onOpenThread={(grievance) => setThreadGrievanceId(grievance.id)}
            />
          )}
                    {activePage === "Profile" && (
            <UserProfileSection
              session={session}
              onChangePassword={onChangePassword}
            />
          )}
          {activePage === "Answer Keys" && (
            <AnswerKeyManager session={session} />
          )}
          {["Guidelines", "Notice Board"].includes(activePage) && (
            <PortalPlaceholderPage
              page={activePage}
              canEditContent={false}
              userId={session.userId}
              audience="faculty"
            />
          )}
        </div>
      </div>
      <TeachingStaffCaseDialog
        key={`${activeAction?.grievance.id || "none"}-${activeAction?.mode || "closed"}`}
        grievance={activeAction?.grievance}
        mode={activeAction?.mode}
        onClose={() => setActiveAction(null)}
        onAddRemark={() =>
          setActiveAction((current) => ({ ...current, mode: "remark" }))
        }
        onSubmitRemark={handleSubmitRemark}
      />
      <ToastNotice
        message={notice}
        type={noticeType}
        onDismiss={() => setNotice("")}
      />
    </main>
  );
}

export default TeachingStaffPage;
