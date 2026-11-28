// This is a Supabase Edge Function
// Deploy to: supabase/functions/send-daily-lead-summary/index.ts
//
// Sends ONE email a day summarising three lead events from the last 24 hours:
//   lead created, Proposal Shared, Onboarded.
// Recipients: all active Management users (they get every event) and each lead's owner (their own leads only).
//
// Secrets this function needs (Edge Functions -> Secrets):
//   RESEND_API_KEY  your Resend API key (already used by send-daily-followups)
//   FROM_EMAIL      the sender, e.g.  FeeMonk <notifications@feemonk.com>   (domain must be verified in Resend)
//   CRON_SECRET     any long random string; the daily schedule sends it so nobody else can trigger this function
//
// Optional URL parameters, for testing:
//   ?hours=168         look back 7 days instead of 24 hours
//   ?dry=1             do not send anything, just show who would receive what
//   ?test_to=you@x.com send a single digest (all events) only to this address

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// <pure>
type EventKind = 'LEAD_CREATED' | 'PROPOSAL_SHARED' | 'COMPLETED'

interface LeadEvent {
  id: string
  kind: EventKind
  leadName: string
  ownerName: string
  ownerEmail: string | null
  ownerActive: boolean
  changedBy: string
  at: string
}

interface Person { name: string; email: string }

const KINDS: { kind: EventKind; heading: string }[] = [
  { kind: 'LEAD_CREATED', heading: 'New leads' },
  { kind: 'PROPOSAL_SHARED', heading: 'Proposals shared' },
  { kind: 'COMPLETED', heading: 'Onboarded' },
]

const esc = (s: string) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const istTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Managers receive every event; an owner receives only the events on their own leads. One entry per email address.
function buildRecipients(events: LeadEvent[], managers: Person[]) {
  const byEmail = new Map<string, { name: string; events: Map<string, LeadEvent> }>()
  const add = (email: string, name: string, ev: LeadEvent) => {
    const key = email.toLowerCase()
    if (!byEmail.has(key)) byEmail.set(key, { name, events: new Map() })
    byEmail.get(key)!.events.set(ev.id, ev)
  }
  for (const ev of events) {
    for (const m of managers) add(m.email, m.name, ev)
    if (ev.ownerEmail && ev.ownerActive) add(ev.ownerEmail, ev.ownerName, ev)
  }
  return byEmail
}

function buildHtml(name: string, events: LeadEvent[], dateLabel: string, hours: number) {
  const period = hours === 24 ? 'the last 24 hours' : `the last ${hours} hours`
  let html = `<div style="font-family:Arial,sans-serif;color:#1e293b;max-width:640px">
    <h2 style="margin:0 0 4px">FeeMonk daily lead summary</h2>
    <p style="margin:0 0 16px;color:#64748b">${esc(dateLabel)}</p>
    <p>Hi ${esc(name)}, here is what happened in ${period}.</p>`
  if (events.length === 0) html += `<p style="color:#64748b">No new leads, proposals shared or onboardings.</p>`
  for (const { kind, heading } of KINDS) {
    const rows = events.filter(e => e.kind === kind).sort((a, b) => a.at.localeCompare(b.at))
    if (rows.length === 0) continue
    html += `<h3 style="margin:20px 0 8px">${heading} (${rows.length})</h3>
      <table style="border-collapse:collapse;width:100%;font-size:14px">
      <tr style="background:#f1f5f9;text-align:left"><th style="padding:6px 8px">Lead</th><th style="padding:6px 8px">Owner</th><th style="padding:6px 8px">Changed by</th><th style="padding:6px 8px">When (IST)</th></tr>`
    for (const e of rows) {
      html += `<tr style="border-bottom:1px solid #e2e8f0"><td style="padding:6px 8px"><strong>${esc(e.leadName)}</strong></td><td style="padding:6px 8px">${esc(e.ownerName)}</td><td style="padding:6px 8px">${esc(e.changedBy)}</td><td style="padding:6px 8px">${esc(istTime(e.at))}</td></tr>`
    }
    html += `</table>`
  }
  html += `<p style="margin-top:24px;color:#64748b">Best regards,<br/>FeeMonk System</p></div>`
  return html
}
// </pure>

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const resendApiKey = Deno.env.get('RESEND_API_KEY')
const fromEmail = Deno.env.get('FROM_EMAIL')
const cronSecret = Deno.env.get('CRON_SECRET')

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

serve(async (req) => {
  try {
    if (!cronSecret) return json({ error: 'CRON_SECRET is not set for this function' }, 500)
    if (req.headers.get('x-cron-secret') !== cronSecret) return json({ error: 'Unauthorized' }, 401)

    const url = new URL(req.url)
    const hours = Math.min(Math.max(parseInt(url.searchParams.get('hours') || '24', 10) || 24, 1), 24 * 31)
    const dry = url.searchParams.get('dry') === '1'
    const testTo = url.searchParams.get('test_to')
    if (!dry && (!resendApiKey || !fromEmail)) return json({ error: 'RESEND_API_KEY and FROM_EMAIL must be set' }, 500)

    const since = new Date(Date.now() - hours * 3600 * 1000).toISOString()
    const { data: rows, error } = await supabase
      .from('lead_status_history')
      .select(`id, to_status, from_status, changed_at,
        changer:users!lead_status_history_changed_by_fkey(name),
        lead:leads(name, owner:users!leads_created_by_fkey(name, email, active))`)
      .in('to_status', ['LEAD_CREATED', 'PROPOSAL_SHARED', 'COMPLETED'])
      .eq('is_estimated', false)
      .gte('changed_at', since)
      .order('changed_at')
    if (error) throw error

    const events: LeadEvent[] = (rows || [])
      // A lead moved back to "Lead Created" is not a new lead; only count the real creation (no previous status)
      .filter((r: any) => r.lead && (r.to_status !== 'LEAD_CREATED' || r.from_status === null))
      .map((r: any) => ({
        id: r.id,
        kind: r.to_status as EventKind,
        leadName: r.lead.name,
        ownerName: r.lead.owner?.name || 'Unknown',
        ownerEmail: r.lead.owner?.email || null,
        ownerActive: r.lead.owner?.active !== false,
        changedBy: r.changer?.name || 'System',
        at: r.changed_at,
      }))

    const { data: mgrs, error: mgrErr } = await supabase
      .from('users').select('name, email').eq('role', 'Management').eq('active', true).not('email', 'is', null)
    if (mgrErr) throw mgrErr
    const managers: Person[] = (mgrs || []).filter((m: any) => m.email)

    const dateLabel = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' })

    let emails: { to: string; name: string; events: LeadEvent[] }[]
    if (testTo) {
      emails = [{ to: testTo, name: 'there', events }]
    } else {
      const recipients = buildRecipients(events, managers)
      emails = [...recipients.entries()].map(([to, r]) => ({ to, name: r.name, events: [...r.events.values()] }))
    }

    if (!testTo && events.length === 0) return json({ message: 'No events in this period, nothing sent', hours })

    if (dry) {
      return json({ dry: true, hours, eventCount: events.length, recipients: emails.map(e => ({ to: e.to, events: e.events.length })) })
    }

    // Resend accepts up to 100 emails per batch request
    const payload = emails.map(e => ({
      from: fromEmail,
      to: [e.to],
      subject: `FeeMonk daily lead summary - ${dateLabel}`,
      html: buildHtml(e.name, e.events, dateLabel, hours),
    }))
    let sent = 0
    const failures: string[] = []
    for (let i = 0; i < payload.length; i += 100) {
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${resendApiKey}` },
        body: JSON.stringify(payload.slice(i, i + 100)),
      })
      if (res.ok) sent += payload.slice(i, i + 100).length
      else failures.push(`${res.status} ${await res.text()}`)
    }

    if (failures.length) return json({ error: 'Some emails failed to send', sent, failures }, 500)
    return json({ message: 'Daily lead summary sent', sent, events: events.length, hours })
  } catch (err) {
    return json({ error: (err as Error).message }, 500)
  }
})
