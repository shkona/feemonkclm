import { useState } from "react";
import { supabase } from "./supabase";

const ENTITY_TYPES = ["Private Limited", "Limited Liability", "Partnership Firm", "Proprietorship", "Trust/Society", "Other"];
const VINTAGES = ["0-1 Year", "1-3 Years", ">3 years"];

const rupees = v => "₹" + Number(v).toLocaleString("en-IN");
const yesNo = v => (v ? "Yes" : "No");

const labelStyle = { display: "block", fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 6 };
const inputStyle = { width: "100%", border: "1px solid #e2e8f0", borderRadius: 6, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box", outline: "none", background: "#fff" };

function YesNo({ value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      {["yes", "no"].map(v => {
        const active = value === v;
        return (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={active}
            style={{ flex: 1, padding: "8px 0", borderRadius: 6, border: "1px solid", borderColor: active ? "#2563eb" : "#e2e8f0", background: active ? "#eff6ff" : "#fff", color: active ? "#2563eb" : "#64748b", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            {v === "yes" ? "Yes" : "No"}
          </button>
        );
      })}
    </div>
  );
}

export function PreSalesModal({ leadId, currentUser, onClose, onSaved }) {
  const [entityType, setEntityType] = useState("");
  const [vintage, setVintage] = useState("");
  const [gst, setGst] = useState("");
  const [turnover, setTurnover] = useState("");
  const [programs, setPrograms] = useState("");
  const [domain, setDomain] = useState("");
  const [ticket, setTicket] = useState("");
  const [jobGuarantee, setJobGuarantee] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    const t = parseFloat(turnover), k = parseFloat(ticket);
    if (!entityType || !vintage || !gst || !programs.trim() || !domain.trim() || !jobGuarantee || turnover === "" || ticket === "") {
      setError("Please fill in every field");
      return;
    }
    if (isNaN(t) || t < 0 || isNaN(k) || k < 0) {
      setError("Turnover and ticket size must be valid amounts");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const { error: err } = await supabase.from("lead_presales").insert({
        lead_id: leadId,
        entity_type: entityType,
        vintage,
        gst_registered: gst === "yes",
        avg_turnover_3m: t,
        flagship_programs: programs.trim(),
        domain: domain.trim(),
        avg_ticket_size: k,
        job_guarantee: jobGuarantee === "yes",
        created_by: currentUser.id,
      });
      if (err) {
        if (err.code === "23505") { onSaved(); onClose(); return; }
        throw err;
      }
      onSaved();
      onClose();
    } catch (err) {
      console.error("Error saving pre-sales details:", err);
      setError(err.message || "Failed to save pre-sales details");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 10, padding: 24, maxWidth: 560, width: "100%", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 10px 25px rgba(0,0,0,0.2)" }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>Pre-sales details</h2>
        <p style={{ fontSize: 12, color: "#64748b", margin: "0 0 16px" }}>Captured from the discovery call. This can only be filled once per lead.</p>

        {error && <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 6, padding: 10, marginBottom: 16, color: "#b91c1c", fontSize: 12 }}>{error}</div>}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
          <div>
            <label style={labelStyle}>Type of entity</label>
            <select value={entityType} onChange={e => setEntityType(e.target.value)} style={inputStyle}>
              <option value="">Select...</option>
              {ENTITY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Vintage</label>
            <select value={vintage} onChange={e => setVintage(e.target.value)} style={inputStyle}>
              <option value="">Select...</option>
              {VINTAGES.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
          <div>
            <label style={labelStyle}>Is the company GST registered?</label>
            <YesNo value={gst} onChange={setGst} />
          </div>
          <div>
            <label style={labelStyle}>Is there a job guarantee?</label>
            <YesNo value={jobGuarantee} onChange={setJobGuarantee} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
          <div>
            <label style={labelStyle}>Average turnover, last 3 months (₹)</label>
            <input type="number" min="0" value={turnover} onChange={e => setTurnover(e.target.value)} placeholder="e.g., 1500000" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Average ticket size (₹)</label>
            <input type="number" min="0" value={ticket} onChange={e => setTicket(e.target.value)} placeholder="e.g., 120000" style={inputStyle} />
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Domain of the institute</label>
          <input type="text" value={domain} onChange={e => setDomain(e.target.value)} placeholder="e.g., Data science, Nursing, K-12" style={inputStyle} />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={labelStyle}>Flagship programs</label>
          <textarea value={programs} onChange={e => setPrograms(e.target.value)} placeholder="List the main programs the institute offers" style={{ ...inputStyle, minHeight: 80, resize: "vertical" }} />
        </div>

        <div style={{ display: "flex", gap: 12 }}>
          <button onClick={handleSubmit} disabled={saving}
            style={{ flex: 1, background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, padding: "10px", fontSize: 13, fontWeight: 600, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.5 : 1, fontFamily: "inherit" }}>
            {saving ? "Saving..." : "Save pre-sales details"}
          </button>
          <button onClick={onClose} disabled={saving}
            style={{ flex: 1, background: "#fff", color: "#475569", border: "1px solid #e2e8f0", borderRadius: 6, padding: "10px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: ".4px" }}>{label}</label>
      <p style={{ fontSize: 14, fontWeight: 600, color: "#1e293b", margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{children}</p>
    </div>
  );
}

export function PreSalesSection({ presales }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", padding: 24 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: "#1e293b", margin: 0 }}>Pre-sales</h2>
        <span style={{ fontSize: 12, color: "#94a3b8" }}>
          Captured {new Date(presales.created_at).toLocaleDateString("en-IN")}{presales.users?.name ? ` by ${presales.users.name}` : ""}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px" }}>
        <Field label="Type of entity">{presales.entity_type}</Field>
        <Field label="Vintage">{presales.vintage}</Field>
        <Field label="GST registered">{yesNo(presales.gst_registered)}</Field>
        <Field label="Job guarantee">{yesNo(presales.job_guarantee)}</Field>
        <Field label="Average turnover, last 3 months">{rupees(presales.avg_turnover_3m)}</Field>
        <Field label="Average ticket size">{rupees(presales.avg_ticket_size)}</Field>
        <Field label="Domain of the institute">{presales.domain}</Field>
        <Field label="Flagship programs">{presales.flagship_programs}</Field>
      </div>
    </div>
  );
}
