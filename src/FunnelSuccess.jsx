import { useState, useEffect } from "react";
import { supabase } from "./supabase";

const PAGE_SIZE = 20;
const PROPOSAL_STATUSES = ["PROPOSAL_SHARED", "MOU_IN_PROGRESS", "COMPLETED"];

const STAGES = [
  { id: "leads",     label: "Leads",       color: "#2563eb", test: () => true },
  { id: "proposals", label: "Proposals",   color: "#b45309", test: l => PROPOSAL_STATUSES.includes(l.status) },
  { id: "wins",      label: "Closed Wins", color: "#15803d", test: l => l.status === "COMPLETED" },
];

const ROW_H = 76;
const MIN_WIDTH = 40;

const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "0%");
const fmtDate = d => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const websiteHref = w => (/^https?:\/\//i.test(w) ? w : "https://" + w);
const websiteLabel = w => w.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
const isoDay = d => d.toISOString().split("T")[0];

function defaultFrom() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return isoDay(d);
}

// Supabase returns at most 1000 rows per request, so page until exhausted
async function fetchAll(buildQuery) {
  const size = 1000, rows = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await buildQuery().range(from, from + size - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < size) break;
  }
  return rows;
}

export default function FunnelSuccess({ currentUser }) {
  const isMgmt = currentUser.role === "Management";
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState(defaultFrom());
  const [toDate, setToDate] = useState(isoDay(new Date()));
  const [filterUser, setFilterUser] = useState("");
  const [users, setUsers] = useState([]);
  const [stage, setStage] = useState("leads");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (isMgmt) supabase.from("users").select("id,name").order("name").then(({ data }) => setUsers(data || []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const start = new Date(fromDate + "T00:00:00");
        const end = new Date(toDate + "T00:00:00");
        end.setDate(end.getDate() + 1);
        const rows = await fetchAll(() => {
          let q = supabase.from("leads").select("id,name,status,created_at,website")
            .gte("created_at", start.toISOString()).lt("created_at", end.toISOString())
            .order("created_at", { ascending: false }).order("id");
          if (!isMgmt) q = q.eq("created_by", currentUser.id);
          else if (filterUser) q = q.eq("created_by", filterUser);
          return q;
        });
        if (!cancelled) setLeads(rows);
      } catch (err) {
        console.error("Error loading funnel:", err);
        if (!cancelled) { setError(err.message || "Failed to load funnel"); setLeads([]); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [fromDate, toDate, filterUser]);

  const byStage = Object.fromEntries(STAGES.map(s => [s.id, leads.filter(s.test)]));
  const counts = STAGES.map(s => byStage[s.id].length);

  // Funnel geometry: each bar's top is as wide as its own share of leads, its bottom as wide as the next stage's
  const widths = counts.map((c, i) => (counts[0] > 0 ? Math.max(MIN_WIDTH, (c / counts[0]) * 100) : 100 - 20 * i));
  const bottoms = widths.map((w, i) => (i < widths.length - 1 ? widths[i + 1] : w * 0.82));
  const shape = i => {
    const tl = (100 - widths[i]) / 2, tr = 100 - tl, bl = (100 - bottoms[i]) / 2, br = 100 - bl;
    return `polygon(${tl}% 0, ${tr}% 0, ${br}% 100%, ${bl}% 100%)`;
  };

  const notes = [
    "All leads created in this period",
    `${pct(counts[1], counts[0])} of leads`,
    `${pct(counts[2], counts[1])} of proposals · ${pct(counts[2], counts[0])} of leads`,
  ];

  const active = STAGES.find(s => s.id === stage);
  const rows = byStage[stage];
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const pickStage = id => { setStage(id); setPage(1); };
  const labelStyle = { display: "block", fontSize: 10, fontWeight: 600, color: "#475569", marginBottom: 4, textTransform: "uppercase" };
  const inputStyle = { padding: "6px 8px", borderRadius: 6, border: "1px solid #e2e8f0", fontSize: 12, fontFamily: "inherit", boxSizing: "border-box", background: "#fff" };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1e293b", margin: 0 }}>Funnel Success</h1>
          <p style={{ fontSize: 13, color: "#64748b", margin: "4px 0 0" }}>From lead to closed win. Click a stage to see its leads.</p>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div><label style={labelStyle}>From</label><input type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setPage(1); }} style={inputStyle} /></div>
          <div><label style={labelStyle}>To</label><input type="date" value={toDate} onChange={e => { setToDate(e.target.value); setPage(1); }} style={inputStyle} /></div>
          {isMgmt && (
            <div>
              <label style={labelStyle}>Sales Associate</label>
              <select value={filterUser} onChange={e => { setFilterUser(e.target.value); setPage(1); }} style={{ ...inputStyle, minWidth: 150, cursor: "pointer" }}>
                <option value="">All Associates</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {error && <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 8, padding: 12, marginBottom: 16, color: "#b91c1c", fontSize: 12 }}>{error}</div>}

      {/* Funnel */}
      <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", padding: "16px 20px", marginBottom: 16, opacity: loading ? 0.6 : 1, transition: "opacity .15s" }}>
        {STAGES.map((s, i) => {
          const selected = s.id === stage;
          return (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <button
                onClick={() => pickStage(s.id)}
                aria-pressed={selected}
                title={`Show ${s.label.toLowerCase()}`}
                style={{ flex: 1, height: ROW_H, padding: 0, border: "none", background: "none", cursor: "pointer", position: "relative", fontFamily: "inherit" }}
              >
                <div style={{ position: "absolute", inset: 0, background: s.color, clipPath: shape(i), opacity: selected ? 1 : 0.55, transition: "opacity .15s" }} />
                <div style={{ position: "relative", color: "#fff", textAlign: "center", lineHeight: 1.15 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".6px" }}>{s.label}{selected ? " ▾" : ""}</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{counts[i]}</div>
                </div>
              </button>
              <div style={{ width: 250, fontSize: 12, color: "#64748b", flexShrink: 0 }}>{notes[i]}</div>
            </div>
          );
        })}
      </div>

      {/* Leads behind the selected stage */}
      <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid #f1f5f9" }}>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: active.color }} />
          <span style={{ fontSize: 14, fontWeight: 700, color: "#1e293b" }}>{active.label}</span>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>({rows.length})</span>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              {["Lead", "Date ingested", "URL"].map(h => (
                <th key={h} style={{ textAlign: "left", padding: "9px 16px", fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: ".4px", background: "#fafafa", borderBottom: "1px solid #f1f5f9" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} style={{ textAlign: "center", padding: 32, color: "#94a3b8" }}>Loading...</td></tr>
            ) : pageRows.length === 0 ? (
              <tr><td colSpan={3} style={{ textAlign: "center", padding: 32, color: "#94a3b8" }}>No leads at this stage in the selected period</td></tr>
            ) : pageRows.map(l => (
              <tr key={l.id} style={{ borderBottom: "1px solid #f8fafc" }}>
                <td style={{ padding: "10px 16px", fontWeight: 600, color: "#1e293b" }}>{l.name}</td>
                <td style={{ padding: "10px 16px", color: "#64748b", whiteSpace: "nowrap" }}>{fmtDate(l.created_at)}</td>
                <td style={{ padding: "10px 16px" }}>
                  {l.website ? <a href={websiteHref(l.website)} target="_blank" rel="noopener noreferrer" style={{ color: "#2563eb", textDecoration: "none" }}>{websiteLabel(l.website)}</a> : <span style={{ color: "#cbd5e1" }}>--</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > PAGE_SIZE && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", borderTop: "1px solid #f1f5f9", fontSize: 12, color: "#64748b" }}>
            <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, rows.length)} of {rows.length}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button onClick={() => setPage(p => p - 1)} disabled={page <= 1} style={{ padding: "5px 12px", borderRadius: 6, border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontSize: 12, fontWeight: 600, cursor: page <= 1 ? "not-allowed" : "pointer", opacity: page <= 1 ? 0.5 : 1, fontFamily: "inherit" }}>← Prev</button>
              <span>Page {page} of {totalPages}</span>
              <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages} style={{ padding: "5px 12px", borderRadius: 6, border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontSize: 12, fontWeight: 600, cursor: page >= totalPages ? "not-allowed" : "pointer", opacity: page >= totalPages ? 0.5 : 1, fontFamily: "inherit" }}>Next →</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
