"use client";

import { useEffect, useState, useCallback } from "react";
import { getDiscoveredJobs, triggerJobSearch, updateJobMatchStatus } from "@/utils/autoapply_api";
import JobCard from "@/components/autoapply/JobCard";
import SkipFeedbackModal from "@/components/autoapply/SkipFeedbackModal";
import { useToast } from "@/components/Toast";
import { Briefcase, Sparkles, CheckCircle2, Search, Filter, Layers, RefreshCw, Clock } from "lucide-react";

const PLATFORMS = [
  { key: "all", label: "All Platforms" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "instahyre", label: "Instahyre" },
  { key: "unstop", label: "Unstop India" },
  { key: "wellfound", label: "Wellfound" },
  { key: "jobicy", label: "Jobicy" },
  { key: "arbeitnow", label: "Arbeitnow" },
  { key: "remotive", label: "Remotive" },
  { key: "indeed", label: "Indeed / JSearch" },
  { key: "foundit", label: "Foundit" },
];

const DATE_FILTERS = [
  { key: "all", label: "All Time" },
  { key: "24h", label: "Last 24 Hours" },
  { key: "72h", label: "Last 72 Hours" },
  { key: "7d", label: "Last 1 Week" },
  { key: "30d", label: "Last 1 Month" },
];

export default function DiscoveredJobsPage() {
  const toast = useToast();
  const [jobs, setJobs] = useState([]);
  const [filter, setFilter] = useState("matched");
  const [platform, setPlatform] = useState("all");
  const [postedWithin, setPostedWithin] = useState("all");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [searching, setSearching] = useState(false);
  const [skipTarget, setSkipTarget] = useState(null);
  const [skipping, setSkipping] = useState(false);

  const loadJobs = useCallback(async (isLoadMore = false) => {
    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const currentOffset = isLoadMore ? jobs.length : 0;
      const data = await getDiscoveredJobs({
        status: filter,
        platform: platform,
        search: search,
        postedWithin: postedWithin,
        limit: 50,
        offset: currentOffset,
      });

      if (isLoadMore) {
        setJobs((prev) => [...prev, ...data]);
        setHasMore(data.length === 50);
      } else {
        setJobs(data);
        setHasMore(data.length === 50);
      }
    } catch (err) {
      console.error("Error loading jobs:", err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [filter, platform, search, postedWithin, jobs.length]);

  useEffect(() => {
    loadJobs(false);
  }, [filter, platform, search, postedWithin]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearch(searchInput);
  };

  const handleSearch = async () => {
    setSearching(true);
    try {
      await triggerJobSearch();
      await loadJobs(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  const handleToggleApplied = async (matchId, markAsApplied) => {
    const newStatus = markAsApplied ? "applied" : "matched";

    // 1. Optimistic UI update
    setJobs((prev) =>
      prev.map((item) => (item.id === matchId ? { ...item, status: newStatus } : item))
    );

    // 2. Persist to backend database
    try {
      await updateJobMatchStatus(matchId, newStatus);
    } catch (err) {
      console.error("Failed to update status on server:", err);
      // Revert if request failed
      setJobs((prev) =>
        prev.map((item) => (item.id === matchId ? { ...item, status: markAsApplied ? "matched" : "applied" } : item))
      );
    }
  };

  const handleSkip = (itemOrId) => {
    if (skipping) return;
    const item = typeof itemOrId === "object" ? itemOrId : jobs.find((j) => j.id === itemOrId);
    setSkipTarget(item || { id: itemOrId });
  };

  const handleConfirmSkip = async (reasons) => {
    if (!skipTarget || skipping) return;
    const matchId = skipTarget.id;
    setSkipping(true);
    try {
      const reasonsArray = Array.isArray(reasons) ? reasons : [reasons];
      const res = await updateJobMatchStatus(matchId, "skipped", reasonsArray);
      const cascadedIds = Array.isArray(res?.cascaded_skipped_ids) ? res.cascaded_skipped_ids : [];
      const removedIds = new Set([matchId, ...cascadedIds]);
      setJobs((prev) => prev.filter((item) => !removedIds.has(item.id)));
      setSkipTarget(null);

      if (reasonsArray.some((r) => r.toLowerCase().includes("no longer") || r.toLowerCase().includes("expired"))) {
        toast.info("Marked as closed. ApplyBuddy will not recommend this listing.");
      } else if (reasonsArray.length > 1) {
        toast.success(`Recorded feedback (${reasonsArray.length} issues). ApplyBuddy is tuning your future recommendations!`);
      } else if (reasonsArray[0]?.toLowerCase().includes("location")) {
        toast.success("Location feedback recorded. ApplyBuddy will prioritize your preferred cities.");
      } else if (reasonsArray[0]?.toLowerCase().includes("skill")) {
        toast.success("Skill feedback recorded. Tuning recommendations for your tech stack.");
      } else if (reasonsArray[0]?.toLowerCase().includes("experience")) {
        toast.success("Experience feedback noted. Calibrating seniority filter.");
      } else {
        toast.info("Job skipped.");
      }
    } catch (err) {
      console.error("Failed to skip job:", err);
      toast.error(err?.message || "Failed to skip job. Please try again.");
    } finally {
      setSkipping(false);
    }
  };

  return (
    <div className="aa-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div className="aa-flex-between" style={{ flexWrap: "wrap", gap: 14 }}>
        <div>
          <h1 className="aa-title" style={{ fontSize: "2rem" }}>Discovered Jobs Engine</h1>
          <p className="aa-subtitle">
            Opportunities discovered across LinkedIn, Instahyre, Unstop, Wellfound, Indeed, and more.
          </p>
        </div>

        <button onClick={handleSearch} disabled={searching} className="aa-btn aa-btn-primary">
          <Sparkles size={16} />
          {searching ? "Searching all sources..." : "Discover New Jobs"}
        </button>
      </div>

      {/* Search & Top Controls */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
        {/* Status Filter Tabs */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {[
            { key: "matched", label: "Matched Opportunities" },
            { key: "applied", label: "Applied Jobs ✓" },
            { key: "all", label: "All Discovered" },
            { key: "skipped", label: "Skipped" }
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`aa-btn ${filter === tab.key ? "aa-btn-outline" : "aa-btn-secondary"}`}
              style={{ padding: "6px 14px", fontSize: "0.82rem", fontWeight: filter === tab.key ? 700 : 500 }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Live Search Input */}
        <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: 6, minWidth: 260 }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
            <input
              type="text"
              placeholder="Search title, company, skills..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="aa-input"
              style={{ paddingLeft: 34, fontSize: "0.85rem", height: 38 }}
            />
          </div>
          <button type="submit" className="aa-btn aa-btn-secondary" style={{ padding: "0 12px", height: 38, fontSize: "0.82rem" }}>
            Filter
          </button>
        </form>
      </div>

      {/* Platform Filter Pills */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
        <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
          Platform:
        </span>
        {PLATFORMS.map((p) => {
          const isActive = platform === p.key;
          return (
            <button
              key={p.key}
              onClick={() => setPlatform(p.key)}
              className="aa-badge-tag"
              style={{
                cursor: "pointer",
                border: isActive ? "1px solid var(--teal)" : "1px solid var(--line)",
                background: isActive ? "rgba(45, 212, 191, 0.15)" : "transparent",
                color: isActive ? "var(--teal)" : "var(--muted)",
                fontWeight: isActive ? 700 : 500,
                padding: "4px 12px",
                borderRadius: 20,
                fontSize: "0.78rem",
                whiteSpace: "nowrap",
                transition: "all 0.15s ease"
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Date Posted Filter Pills */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
        <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Clock size={13} color="var(--cyan)" /> Date Posted:
        </span>
        {DATE_FILTERS.map((df) => {
          const isActive = postedWithin === df.key;
          return (
            <button
              key={df.key}
              onClick={() => setPostedWithin(df.key)}
              className="aa-badge-tag"
              style={{
                cursor: "pointer",
                border: isActive ? "1px solid var(--cyan)" : "1px solid var(--line)",
                background: isActive ? "rgba(6, 182, 212, 0.16)" : "transparent",
                color: isActive ? "var(--cyan)" : "var(--muted)",
                fontWeight: isActive ? 700 : 500,
                padding: "4px 12px",
                borderRadius: 20,
                fontSize: "0.78rem",
                whiteSpace: "nowrap",
                transition: "all 0.15s ease"
              }}
            >
              {df.label}
            </button>
          );
        })}
      </div>

      {/* Results Header */}
      {!loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem", color: "var(--muted)" }}>
            <span>
              Showing <strong style={{ color: "var(--text)" }}>{jobs.length}</strong> {filter} opportunities
              {platform !== "all" && <span> on <strong style={{ color: "var(--teal)" }}>{platform.toUpperCase()}</strong></span>}
              {postedWithin !== "all" && <span> posted within <strong style={{ color: "var(--cyan)" }}>{DATE_FILTERS.find((d) => d.key === postedWithin)?.label.replace("Last ", "")}</strong></span>}
              {search && <span> matching &ldquo;<strong style={{ color: "var(--teal)" }}>{search}</strong>&rdquo;</span>}
            </span>
          </div>
          {(platform === "indeed" || platform === "foundit") && (
            <div style={{ padding: "8px 14px", borderRadius: 8, background: "rgba(56, 189, 248, 0.06)", border: "1px solid rgba(56, 189, 248, 0.18)", fontSize: "0.8rem", color: "var(--muted)" }}>
              💡 <strong style={{ color: "var(--text)" }}>Note:</strong> Indeed and Foundit feeds use RapidAPI JSearch. If results are limited, your RapidAPI monthly free plan quota (50 req/mo) may have been reached. Update your key anytime in <a href="/autoapply/settings" style={{ color: "var(--teal)", textDecoration: "underline", fontWeight: 700 }}>Settings</a>.
            </div>
          )}
        </div>
      )}

      {/* Jobs Grid */}
      {loading ? (
        <div style={{ display: "flex", minHeight: "40vh", alignItems: "center", justifyContent: "center" }}>
          <div className="loader-spinner" />
        </div>
      ) : jobs.length === 0 ? (
        <div className="aa-card" style={{ textAlign: "center", padding: 60 }}>
          <Briefcase size={40} color="var(--muted)" style={{ margin: "0 auto 12px", display: "block" }} />
          <h3 style={{ fontSize: "1.2rem", fontWeight: 800, margin: "0 0 6px 0", color: "var(--text)" }}>
            {filter === "applied" ? "No Applied Jobs Saved Yet" : "No Jobs Found"}
          </h3>
          <p className="aa-subtitle" style={{ fontSize: "0.88rem" }}>
            {filter === "applied"
              ? "Tick off 'Mark Applied' on any job card to save it here in your applied jobs tracker."
              : postedWithin !== "all" || platform !== "all"
              ? `No jobs found matching your filters. Try selecting a wider date range or 'All Platforms'.`
              : "Click 'Discover New Jobs' to trigger an instant discovery cycle across all sources."}
          </p>
        </div>
      ) : (
        <>
          <div className="aa-grid-2">
            {jobs.map((item) => (
              <JobCard key={item.id} matchItem={item} onToggleApplied={handleToggleApplied} onSkip={handleSkip} />
            ))}
          </div>

          {/* Load More Button */}
          {hasMore && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}>
              <button
                onClick={() => loadJobs(true)}
                disabled={loadingMore}
                className="aa-btn aa-btn-secondary"
                style={{ padding: "10px 28px", fontSize: "0.9rem" }}
              >
                {loadingMore ? <RefreshCw size={16} className="spin" /> : <Layers size={16} />}
                {loadingMore ? "Loading More Jobs..." : "Load More Opportunities"}
              </button>
            </div>
          )}
        </>
      )}

      {/* Skip Feedback Modal */}
      <SkipFeedbackModal
        isOpen={!!skipTarget}
        targetItem={skipTarget}
        isSubmitting={skipping}
        onClose={() => {
          if (!skipping) setSkipTarget(null);
        }}
        onConfirmSkip={handleConfirmSkip}
      />
    </div>
  );
}
