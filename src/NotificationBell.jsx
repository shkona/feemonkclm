import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase";

const POLL_MS = 60000;

const timeAgo = iso => {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const fmtWhen = meta => {
  if (!meta?.date) return "";
  const d = new Date(String(meta.date).slice(0, 10) + "T00:00:00");
  const date = isNaN(d) ? String(meta.date) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return meta.time ? `${date} at ${String(meta.time).slice(0, 5)}` : date;
};

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

// Follow-ups other people add on leads you can see. The red badge stays until you open the bell.
export default function NotificationBell({ currentUser, onOpenLead }) {
  const [items, setItems] = useState([]);
  const [seenAt, setSeenAt] = useState(null);
  const [open, setOpen] = useState(false);
  const [newSince, setNewSince] = useState(null);
  const wrapRef = useRef(null);
  const seenRef = useRef(null);
  const newestRef = useRef(null);
  const warned = useRef(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("notifications")
      .select("id,lead_id,actor_id,detail,meta,created_at,leads(name),users!notifications_actor_id_fkey(name)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      if (!warned.current) { console.error("Notifications unavailable:", error.message); warned.current = true; }
      return;
    }
    newestRef.current = data[0]?.created_at || null;
    setItems(data.filter(n => n.actor_id !== currentUser.id));

    if (seenRef.current === null) {
      const { data: state } = await supabase.from("notification_state").select("seen_at").eq("user_id", currentUser.id).maybeSingle();
      let seen = state?.seen_at;
      if (!seen) {
        // First time: start with a clean slate instead of flagging the whole backlog
        seen = newestRef.current || new Date(0).toISOString();
        await supabase.from("notification_state").upsert({ user_id: currentUser.id, seen_at: seen });
      }
      seenRef.current = seen;
      setSeenAt(seen);
    }
  }, [currentUser.id]);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const isNew = n => seenAt !== null && new Date(n.created_at) > new Date(seenAt);
  const unseen = items.filter(isNew).length;

  const toggle = async () => {
    if (open) { setOpen(false); return; }
    await load();
    setNewSince(seenRef.current);
    setOpen(true);
    const newest = newestRef.current;
    if (newest && seenRef.current && new Date(newest) > new Date(seenRef.current)) {
      seenRef.current = newest;
      setSeenAt(newest);
      await supabase.from("notification_state").upsert({ user_id: currentUser.id, seen_at: newest });
    }
  };

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button onClick={toggle} aria-label={unseen ? `${unseen} new follow-ups` : "Follow-ups"} title="Follow-ups"
        style={{ position: "relative", background: "none", border: "1px solid #e2e8f0", borderRadius: 8, width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
        <BellIcon />
        {unseen > 0 && (
          <span style={{ position: "absolute", top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9, background: "#ef4444", color: "#fff", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px", border: "2px solid #fff", boxSizing: "content-box" }}>
            {unseen > 9 ? "9+" : unseen}
          </span>
        )}
      </button>

      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, width: 360, maxHeight: 440, overflowY: "auto", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, boxShadow: "0 10px 25px rgba(0,0,0,0.15)", zIndex: 200 }}>
          <div style={{ padding: "12px 14px", borderBottom: "1px solid #f1f5f9", fontSize: 13, fontWeight: 700, color: "#1e293b" }}>Follow-ups</div>
          {items.length === 0 ? (
            <div style={{ padding: "28px 14px", textAlign: "center", fontSize: 12, color: "#94a3b8" }}>No follow-ups from your team yet</div>
          ) : items.slice(0, 20).map(n => {
            const fresh = newSince !== null && new Date(n.created_at) > new Date(newSince);
            return (
              <div key={n.id} onClick={() => { setOpen(false); onOpenLead(n.lead_id); }}
                style={{ display: "flex", gap: 10, padding: "10px 14px", borderBottom: "1px solid #f8fafc", cursor: "pointer", background: fresh ? "#eff6ff" : "#fff" }}
                onMouseEnter={e => (e.currentTarget.style.background = "#f1f5f9")} onMouseLeave={e => (e.currentTarget.style.background = fresh ? "#eff6ff" : "#fff")}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: fresh ? "#ef4444" : "transparent", marginTop: 6, flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, color: "#1e293b" }}>
                    <strong>{n.users?.name || "Someone"}</strong> scheduled a follow-up for <strong>{n.leads?.name || "a lead"}</strong>
                  </div>
                  {fmtWhen(n.meta) && <div style={{ fontSize: 12, color: "#b45309", marginTop: 2 }}>📅 {fmtWhen(n.meta)}</div>}
                  {n.detail && <div style={{ fontSize: 12, color: "#64748b", marginTop: 2, fontStyle: "italic", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{n.detail}</div>}
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 3 }}>{timeAgo(n.created_at)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
