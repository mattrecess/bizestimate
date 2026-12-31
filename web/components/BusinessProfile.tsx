"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Business, Comparable, Headcount, LenderLink, Loan, Location, Property, Prospect, Transaction } from "@/lib/business";
import { money, moneyRange } from "@/lib/format";
import ContactCard from "./ContactCard";
import Bankers from "./Bankers";
import type { PersonEmail } from "@/lib/contact";
import { askSignIn } from "@/lib/saved";
import { ownershipType } from "@/lib/ownership";
import RadarButton from "./RadarButton";
import PipelineBox from "./PipelineBox";
import HeadcountChart from "./HeadcountChart";
import ValueChart, { valueHistory } from "./ValueChart";
import { CustomersSuppliers, WhatTheyDo } from "./Offering";
import PublicRecords, { type SourceRecord } from "./PublicRecords";
import BenefitsInsurance from "./BenefitsInsurance";
import { estimateValue } from "@/lib/valuation";
import { displayName } from "@/lib/seo";
import { leadership } from "@/lib/leadership";
import { industryLabel, slug } from "@/lib/industries";
import Icon, { industryIcon } from "./Icon";
import MiniMap from "./MiniMap";
import { isLaunched, stateName, stateSlug } from "@/lib/states";

export type Profile = Business & { loans: Loan[]; comps?: Comparable[]; headcounts?: Headcount[]; sources?: SourceRecord[]; lenders?: LenderLink[]; locations?: Location[];
  property?: Property | null; prospects?: { market: string; items: Prospect[] }[]; transactions?: Transaction[] };

// "https://www.blastrac.com/" -> "blastrac.com"
function siteLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Website";
  }
}

// The company's LinkedIn page itself: DuckDuckGo's "!ducky" jumps straight to the top result of a
// search limited to LinkedIn company pages (used until the LinkedIn step has found the exact page).
function linkedInSearch(b: Profile) {
  const name = b.name.replace(/,?\s+(LLC|L\.L\.C\.|INC\.?|CORP\.?|CO\.?|PLLC|LTD\.?)$/i, "");
  return `https://duckduckgo.com/?q=${encodeURIComponent(`!ducky site:linkedin.com/company "${name}" ${b.city ?? ""} ${stateName(b.state)}`)}`;
}

const pct = (v: unknown) => (v == null ? "—" : `${(Number(v) * 100).toFixed(0)}%`);
const initials = (name: string) => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Year of the first PPP loan (headcounts were reported then): 2020 for most, 2021 for second-draw-only.
const pppYear = (loans: Loan[]) => {
  const d = loans.find((l) => l.date_approved)?.date_approved;
  return d ? new Date(d).getFullYear() : 2020;
};


// Shared by the full business page and the explorer's side panel (compact: no mini-map).
export default function BusinessProfile({ b, compact = false, onSelect, onWebsite }: {
  b: Profile;
  compact?: boolean;
  onSelect?: (id: number) => void;
  onWebsite?: (url: string) => void;   // shows the website beside the profile (wide screens), where it allows that
}) {
  const [copied, setCopied] = useState(false);
  // Whether the company's website can be shown in the preview: checked when the profile opens, so the
  // click is instant; sites that forbid it (or phones) open in a new tab as before.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    setPreviewUrl(null);
    if (!onWebsite || !b.website || !window.matchMedia("(min-width: 1100px)").matches) return;
    const ctrl = new AbortController();
    fetch(`/api/website-preview/${b.id}`, { signal: ctrl.signal }).then((r) => r.json())
      .then((d) => { if (d.ok) setPreviewUrl(d.url); }).catch(() => {});
    return () => ctrl.abort();
  }, [b.id, b.website, onWebsite]);
  const avg = b.est_method === "industry_average";           // no business-specific data at all
  const noLoan = !b.loans.length;
  const fromPlan = b.est_method === "retirement_plan";       // re-based on the newest Form 5500 count
  const reported = b.est_method === "reported";              // SEC, FDIC or Form 990 figures
  const fleet = b.est_method === "fleet";                    // trucking company known from its FMCSA registration
  const approximate = b.geo_precision === "zip";             // placed at its ZIP: the address couldn't be mapped
  const src = Object.fromEntries((b.sources ?? []).map((s) => [s.source, s.data as Record<string, any>]));  // eslint-disable-line @typescript-eslint/no-explicit-any
  // The owner's own profile, only while it's for the owner we show (it was found for a name).
  const ownerLinkedIn = src.linkedin?.owner_url && src.linkedin.owner_name === b.owner_name ? src.linkedin.owner_url : null;
  const lead = leadership(b, b.sources ?? [], ownerLinkedIn);
  const ownerEntry = lead.people.find((p) => p.owner);
  // Your corrections (signed in to /admin): set the owner, take a wrong person off the page.
  const [admin, setAdmin] = useState(false);
  const [editPeople, setEditPeople] = useState(false);   // admin: show the correction tools
  // Each person's email, once contact info is shown (lib/contact.ts people), for the leadership list.
  const [personEmails, setPersonEmails] = useState<PersonEmail[] | null>(null);
  const emailOf = (name: string) => personEmails?.find((p) => p.name.toLowerCase() === name.toLowerCase());
  const [editOwner, setEditOwner] = useState<{ name: string; title: string } | null>(null);
  const [fixed, setFixed] = useState<{ owner?: { name: string; title: string }; hidden: string[] }>({ hidden: [] });
  useEffect(() => {
    setAdmin(false); setEditOwner(null); setFixed({ hidden: [] }); setEditPeople(false); setPersonEmails(null);
    fetch(`/api/admin/people/${b.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setAdmin(!!d?.admin)).catch(() => {});
  }, [b.id]);
  async function fixPeople(body: { action: "owner" | "hide"; name: string; title?: string }) {
    const r = await fetch(`/api/admin/people/${b.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) return;
    if (body.action === "owner") { setFixed((f) => ({ ...f, owner: { name: body.name, title: body.title || "Owner" } })); setEditOwner(null); }
    else setFixed((f) => ({ ...f, hidden: [...f.hidden, body.name.toLowerCase()] }));
  }
  // Executives found with the "Search the web for executives" button are added at once (and saved).
  const [execSearch, setExecSearch] = useState<{ busy?: boolean; message?: string; found?: { name: string; title: string; url: string }[] }>({});
  const team = [...lead.people.filter((p) => !p.owner && !fixed.hidden.includes(p.name.toLowerCase())
      && p.name.toLowerCase() !== fixed.owner?.name.toLowerCase()),
    ...(execSearch.found ?? []).filter((f) => !lead.people.some((p) => p.name.toLowerCase() === f.name.toLowerCase()))
      .map((f) => ({ name: f.name, title: f.title, sources: ["Web search"], url: f.url, linkedin: undefined as string | undefined }))];
  const [showTeam, setShowTeam] = useState(false);
  // "Search the web for the owner" (app/api/owner-search): a found owner shows here at once and is saved.
  const [ownerSearch, setOwnerSearch] = useState<{ busy?: boolean; done?: boolean; message?: string;
    found?: { name: string; title: string; url: string } }>({});
  const ownerName = fixed.owner?.name ?? b.owner_name ?? ownerSearch.found?.name ?? null;
  const ownerTitle = fixed.owner ? fixed.owner.title : b.owner_name ? b.owner_title : ownerSearch.found?.title;
  const ownerSource = fixed.owner ? null : b.owner_name ? b.owner_source : ownerSearch.found?.url;
  // Earliest of the record-based year and the founding year the company's own site states.
  // When its public records were last refreshed (each source's row is rewritten when its step runs).
  const checked = (b.sources ?? []).map((s) => s.updated_at ?? "").sort().pop() || null;
  const founded = [src.founded?.year, src.fdic?.founded, src.fmcsa?.registered, src.website_profile?.founded_year]
    .filter((y): y is number => typeof y === "number").sort((a, b) => a - b)[0] ?? null;
  // Founder-owned, PE-backed, public... (lib/ownership.ts). Under a PE firm or parent company, the person we
  // found is shown as the previous owner.
  const own = ownershipType({ owner_name: ownerName, owner_title: ownerTitle, name: b.name, founded }, src, b.transactions ?? []);
  const owned = own.kind === "pe" || own.kind === "corporate";
  // Leadership emails when the owner isn't known (so there's no owner contact card): the same lookup as
  // "Show contact info", counted the same way (lib/reveals.ts).
  async function revealPeople() {
    const res = await fetch(`/api/contact/${b.id}`);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || data.signIn) { askSignIn({ contactFor: b.name }); return; }
    if (res.status === 402) { window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: data.used, limit: data.limit, price: data.price } })); return; }
    if (res.ok) setPersonEmails(data.people ?? []);
  }
  async function findExecutives() {
    setExecSearch((s) => ({ ...s, busy: true, message: undefined }));
    try {
      const res = await fetch(`/api/leadership-search/${b.id}`, { method: "POST" });
      if (res.status === 401) { setExecSearch((s) => ({ ...s, busy: false })); askSignIn({ ownerFor: b.name }); return; }
      const data = await res.json();
      if (res.status === 402) {
        setExecSearch((s) => ({ ...s, busy: false }));
        window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: data.used, limit: data.limit, price: data.price, kind: "owner-search" } }));
        return;
      }
      if (!res.ok) { setExecSearch((s) => ({ ...s, busy: false, message: data.error ?? "The search didn't go through. Try again in a minute." })); return; }
      setExecSearch((s) => ({ busy: false, found: [...(s.found ?? []), ...data.people],
        message: data.people.length ? `Found ${data.people.length} ${data.people.length === 1 ? "person" : "people"}.` : data.message }));
    } catch {
      setExecSearch((s) => ({ ...s, busy: false, message: "The search didn't go through. Try again in a minute." }));
    }
  }
  async function findOwner() {
    setOwnerSearch({ busy: true });
    try {
      const res = await fetch(`/api/owner-search/${b.id}`, { method: "POST" });
      if (res.status === 401) { setOwnerSearch({}); askSignIn({ ownerFor: b.name }); return; }
      const data = await res.json();
      if (res.status === 402) {
        setOwnerSearch({});
        window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: data.used, limit: data.limit, price: data.price, kind: "owner-search" } }));
        return;
      }
      if (!res.ok) { setOwnerSearch({ message: data.error ?? "The search didn't go through. Try again in a minute." }); return; }
      setOwnerSearch(data.owner ? { done: true, found: data.owner } : { message: data.message });
    } catch {
      setOwnerSearch({ message: "The search didn't go through. Try again in a minute." });
    }
  }
  const value = estimateValue({ ...b, public_company: !!src.sec || undefined, is_nonprofit: b.is_nonprofit || !!src.irs990 });
  const ownershipChange = src.sba?.ownership_change_year ?? null;
  const latest = b.headcounts?.length ? b.headcounts[b.headcounts.length - 1] : null;
  // What today's figures rest on, and how recent it is.
  const reportedSrc = src.sec ? `SEC filings (FY${src.sec.year})` : src.fdic ? `FDIC call report (${src.fdic.year})`
    : src.ncua ? `NCUA call report (${src.ncua.quarter})` : src.irs990 ? `IRS Form 990${src.irs990.year ? ` (${src.irs990.year})` : ""}` : "reported figures";
  // The margin actually applied (IRS industry margin adjusted for size) when the data has it.
  const irsMargin = b.est_ebitda_margin != null && b.est_method !== "owner_earnings";
  const margin = irsMargin ? b.est_ebitda_margin : b.ebitda_margin;

  async function share() {
    const url = `${window.location.origin}/business/${b.id}`;
    try {
      if (navigator.share) await navigator.share({ title: b.name, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* share sheet dismissed */ }
  }

  const employeesNow = fromPlan && latest ? latest.employees : fleet && src.fmcsa ? Math.max(src.fmcsa.drivers || 0, src.fmcsa.power_units || 0) : b.jobs_reported;
  const employeesNote = fromPlan && latest ? `on its ${latest.year} 401(k) filing` : fleet ? "drivers (FMCSA)"
    : b.jobs_reported ? `reported in ${pppYear(b.loans)}` : "not reported";
  const confidence = reported || b.est_method === "verified" ? "Reported figures"
    : b.est_confidence === "high" ? "High confidence" : b.est_confidence === "medium" ? "Medium confidence" : "Low confidence";
  // The estimate's position within its range, for the hero bar.
  const span = (lo: number, mid: number, hi: number) => (hi > lo ? Math.min(100, Math.max(0, ((mid - lo) / (hi - lo)) * 100)) : 50);
  const sellLabel = b.sell_score == null ? null : b.sell_score >= 60 ? "High sell likelihood" : b.sell_score >= 40 ? "Likely to sell"
    : b.sell_score >= 20 ? "Some signs of a sale" : "Unlikely to sell soon";
  const known: [boolean, string][] = [
    [!noLoan, noLoan ? "No PPP loan" : `PPP loan, ${pppYear(b.loans)}`],
    [!!latest, latest ? `401(k) filing, ${latest.year}` : "No 401(k) filing"],
    [reported || b.est_method === "verified", reported || b.est_method === "verified" ? "Reported financials" : "No reported financials"],
    [!!b.website, b.website ? "Company website" : "No website found"],
    [!!b.owner_name, b.owner_name ? "Owner named" : "Owner not found"],
    ...(b.locations?.length ? [[true, `${b.locations.length + 1} locations found`] as [boolean, string]] : []),
    ...(src.fmcsa ? [[true, "Trucking registration (FMCSA)"] as [boolean, string]] : []),
    ...(src.contracts ? [[true, "Federal contracts"] as [boolean, string]] : []),
  ];
  // "How we got $X": the estimate as a few lines of arithmetic anyone can follow.
  // "How we got $X": Revenue, EBITDA and Estimated value, each with a line or two of gray arithmetic beneath.
  const steps: { title: string; value: string; notes: string[]; kind?: string }[] = [];
  {
    const mid = Number(b.est_revenue_mid), emp = Number(b.est_revenue_by_employees), pay = Number(b.est_revenue_by_payroll);
    // The simple estimate (employees grown since they were counted x revenue per employee), when the load stored its inputs.
    const counted = Number(b.est_employees), rpe = Number(b.est_rpe);
    const simple = !reported && b.est_method !== "verified" && counted > 0 && rpe > 0
      && ["employees", "retirement_plan", "fleet"].includes(String(b.est_method));
    const notes: string[] = [];
    if (reported || b.est_method === "verified") {
      notes.push(b.est_method === "verified" ? "Verified figures" : `Reported, ${reportedSrc}`);
    } else if (simple) {
      const today = Math.round(counted * (Number(b.est_growth) || 1));
      const unit = b.est_method === "fleet" ? "drivers/trucks" : "employees";
      notes.push(`${today.toLocaleString()} ${unit} × ${money(rpe)} revenue per employee`);
    } else if (b.jobs_reported && emp && (b.est_method === "blend" || b.est_method === "employees")) {
      notes.push(`${b.jobs_reported} employees × ${money(emp / b.jobs_reported)} each`);
    } else if (b.est_method === "payroll" && pay) {
      notes.push("PPP payroll ÷ payroll's usual share of revenue");
    } else if (fromPlan && latest) {
      notes.push(`${latest.employees.toLocaleString()} employees (${latest.year} 401(k) filing) × ${money(mid / latest.employees)} each`);
    } else if (fleet && employeesNow) {
      notes.push(`${Number(employeesNow).toLocaleString()} drivers × ${money(mid / Number(employeesNow))} each`);
    } else if (avg) {
      notes.push(`A typical ${(industryLabel(b.naics) ?? b.industry).toLowerCase()} business in ${stateName(b.state)}`);
    } else if (b.est_method === "owner_earnings") {
      notes.push("Owner earnings on its PPP loan ÷ a 30% margin");
    }
    steps.push({ title: "Revenue", value: money(mid), notes });
    if (b.est_ebitda_mid != null) {
      steps.push({ title: "EBITDA", value: money(b.est_ebitda_mid),
        notes: margin != null && !(src.sec && src.sec.ebitda) ? [`${pct(margin)} margin`] : src.sec?.ebitda ? ["Reported"] : [] });
    }
    if (value) steps.push({ title: "Estimated value", value: money(value.mid), notes: [`${value.multiple}× multiple`], kind: "value" });
  }
  const industryText = industryLabel(b.naics) ?? b.industry;
  // Quick facts under the name, each with its icon.
  // Key facts under the name, as a small card: icon, label, value (and a link where there's somewhere to go).
  const years = founded ? new Date().getFullYear() - founded : null;
  const facts: { icon: string; label: string; value: string; sub?: string; href?: string; title?: string; wide?: boolean }[] = [
    ...(b.address || b.city ? [{ icon: "pin", label: approximate ? "Address (approx.)" : "Address", value: b.address || b.city,
      sub: b.address ? `${b.city}, ${b.state || "OK"}${b.zip ? ` ${b.zip}` : ""}` : stateName(b.state),
      title: approximate ? "We couldn't map this address, so the map pin is placed in its ZIP code" : "Open in Google Maps",
      // Opens Google Maps (the app on a phone), searched with the name so it lands on the business.
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.name, b.address, b.city, b.state || "OK", b.zip].filter(Boolean).join(", "))}` }] : []),
    ...(founded ? [{ icon: "calendar", label: "Founded", value: String(founded), sub: years && years > 1 ? `${years} years in business` : undefined }] : []),
    ...(b.locations?.length ? [{ icon: "map", label: "Locations", value: String(b.locations.length + 1), sub: `in ${stateName(b.state)}` }] : []),
    // A chain or kiosk brand shown once (etl/places_only.py): how many Oklahoma locations it has.
    ...(b.chain_locations ? [{ icon: "map", label: "Locations", value: b.chain_locations.toLocaleString(), sub: `in ${stateName(b.state)}` }] : []),
    // The industry code, linking to every business with it (as the NAICS filter does).
    ...(b.naics ? [{ icon: "briefcase", label: `NAICS ${b.naics}`, value: b.industry ?? "", wide: true, href: `/?q=${b.naics}`,
      sub: b.naics_recorded ? `Corrected from ${b.naics_recorded}, the code it filed` : undefined,
      title: "Every business with this industry code" }] : []),
  ];

  return (
    <div className={compact ? "profile" : "profile full"}>
      <div className="bp-head">
        <div className="bp-top-actions">
          <RadarButton id={String(b.id)} name={b.name} city={b.city} />
          <button className="btn" onClick={share}><Icon name="share" size={15} />{copied ? "Link copied" : "Share"}</button>
        </div>
        <div className="bp-title">
          <div className="ind-icon" aria-hidden><Icon name={industryIcon(b.naics)} size={22} /></div>
          <div className="bp-title-text">
            <h1>{displayName(b.name)}</h1>
            <span className={`bp-own ${own.kind}`} title={own.detail}>{own.label}{own.owner ? ` · ${own.owner}` : ""}</span>
            {/* The plain-English industry; the official NAICS description is in the facts below. */}
            {industryLabel(b.naics) && <div className="bp-industry">
              {/* Its state's market report (an unlaunched state has none: plain text). */}
              {isLaunched(b.state) ? <a href={`/${stateSlug(b.state || "OK")}/${slug(industryLabel(b.naics)!)}${b.city ? `/${slug(b.city)}` : ""}`}>{industryText}</a> : industryText}
            </div>}
          </div>
        </div>
        <ul className="bp-facts">
          {facts.map((f) => {
            const body = (<>
              <span className="bp-fact-ic" aria-hidden><Icon name={f.icon} size={15} /></span>
              <span className="bp-fact-t">
                <span className="bp-fact-k">{f.label}</span>
                <span className="bp-fact-v">{f.value}</span>
                {f.sub && <span className="bp-fact-s">{f.sub}</span>}
              </span>
            </>);
            return (
              <li key={f.label} className={f.wide ? "wide" : ""} title={f.title}>
                {f.href ? <a href={f.href} {...(f.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{body}</a> : <div>{body}</div>}
              </li>
            );
          })}
        </ul>
        {/* Where to read more about the company: its own website and its LinkedIn page. */}
        <div className="bp-links">
          {b.website && (
            <a className="bp-link" href={b.website} target="_blank" rel="nofollow noopener noreferrer"
              onClick={(e) => { if (previewUrl && onWebsite && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onWebsite(previewUrl); } }}>
              <span className="bp-link-ic"><Icon name="globe" size={16} /></span>
              <span className="bp-link-t"><b>Company website</b><span>{previewUrl ? `Preview ${siteLabel(b.website)} beside this` : siteLabel(b.website)}</span></span>
              <Icon name={previewUrl ? "back" : "external"} size={14} className={previewUrl ? "bp-link-out flip" : "bp-link-out"} />
            </a>
          )}
          <a className="bp-link" href={src.linkedin?.company_url || linkedInSearch(b)} target="_blank" rel="nofollow noopener noreferrer">
            <span className="bp-link-ic li"><Icon name="linkedin" size={16} /></span>
            <span className="bp-link-t"><b>{src.linkedin?.company_url ? "LinkedIn page" : "Find on LinkedIn"}</b>
              <span>{src.linkedin?.company_url ? "Company profile and employees" : "Search LinkedIn for this company"}</span></span>
            <Icon name="external" size={14} className="bp-link-out" />
          </a>
        </div>
        {(ownershipChange || src.sec || src.contracts || b.is_nonprofit) && (
          <div className="badges">
            {ownershipChange && <span className="badge warn">New owners FY{ownershipChange}</span>}
            {src.sec && <span className="badge info">Public company{src.sec.tickers?.length ? ` · ${src.sec.tickers.join(", ")}` : ""}</span>}
            {src.contracts && <span className="badge info">Federal contractor</span>}
            {b.is_nonprofit && <span className="badge">Nonprofit</span>}
          </div>
        )}
      </div>

      {/* What the company itself says it does (from its website), right under its name: the most specific text on
          the page, for readers and for search engines. */}
      <WhatTheyDo offering={src.website_offering} industry={industryLabel(b.naics) ?? b.industry} />

      {b.est_method === "branch" ? (
        <div className="branch-note">
          <Icon name="map" size={18} />
          <div>
            <b>A location of {b.parent_name}</b>
            <div className="sub">Revenue, EBITDA and value are for the whole company, on its page.</div>
          </div>
          {b.parent_id && (onSelect
            ? <a className="btn primary" href={`/business/${b.parent_id}`} onClick={(e) => { e.preventDefault(); onSelect(Number(b.parent_id)); }}>View company</a>
            : <Link className="btn primary" href={`/business/${b.parent_id}`}>View company</Link>)}
        </div>
      ) : (
        <>
          {/* One headline number: value where a sale value applies, else revenue. */}
          <div className="bp-hero">
            <div className="bp-hero-top">
              <span>{value ? "Estimated value" : reported ? "Reported revenue" : "Estimated revenue"}</span>
              <span className={`bp-conf ${b.est_confidence === "low" && !reported ? "low" : ""}`}>{confidence}</span>
            </div>
            <div className="bp-hero-v">{money(value ? value.mid : b.est_revenue_mid)}</div>
            {(() => {
              const lo = Number(value ? value.low : b.est_revenue_low), mid = Number(value ? value.mid : b.est_revenue_mid),
                hi = Number(value ? value.high : b.est_revenue_high);
              return hi > lo ? (
                <div className="bp-range">
                  <div className="bp-bar"><span style={{ left: `${span(lo, mid, hi)}%` }} /></div>
                  <div className="bp-range-l"><span>{money(lo)}</span><span>likely range</span><span>{money(hi)}</span></div>
                </div>
              ) : null;
            })()}
            {value && <div className="bp-hero-note">About {value.multiple}× its yearly EBITDA, typical for a company this size in its industry.</div>}
            <div className="bp-hero-note"><Link href={`/correct?business=${b.id}`}>Own this business? Claim it and correct these figures →</Link></div>
            {checked && <div className="bp-hero-note muted">Public records last checked {new Date(checked + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>}
          </div>

          <div className="bp-facts">
            <div><div className="k">Revenue</div><div className="v">{money(b.est_revenue_mid)}</div><div className="r">a year</div></div>
            <div><div className="k">EBITDA</div><div className="v">{money(b.est_ebitda_mid)}</div>
              <div className="r">{margin != null ? `${pct(margin)} of revenue` : "before interest & taxes"}</div></div>
            <div><div className="k">Employees</div><div className="v">{employeesNow ? Number(employeesNow).toLocaleString() : "—"}</div><div className="r">{employeesNote}</div></div>
          </div>
        </>
      )}

      {/* Ownership: who owns it and how to reach them, or a button to search the web for the owner. */}
      <div className="bp-owner">
        <div className="bp-owner-h">Ownership
          {admin && <button type="button" className="bp-edit" title="Edit owner and leadership (admin)" aria-pressed={editPeople}
            onClick={() => setEditPeople((v) => !v)}>✎</button>}</div>
        {owned && (
          <div className="bp-owner-top">
            <div className="bp-owner-av" aria-hidden><Icon name="briefcase" size={18} /></div>
            <div className="bp-owner-who">
              <div className="name">{own.owner}</div>
              <div className="src">{own.kind === "pe" ? "Private equity owner" : "Parent company"}
                {own.since && <> · since {new Date(own.since + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short" })}</>}</div>
              {own.ownerUrl && (
                <a className="bp-owner-site" href={own.ownerUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="globe" size={13} />{own.ownerUrl.replace(/^https?:\/\/(www\.)?/, "")}</a>
              )}
            </div>
          </div>
        )}
        <div className="bp-owner-top">
          <div className="bp-owner-av" aria-hidden>{ownerName ? initials(ownerName) : <Icon name="user" size={18} />}</div>
          <div className="bp-owner-who">
            <div className="name">{ownerName ?? (owned ? "Previous owner not found yet" : "Owner not found yet")}</div>
            <div className="src">
              {ownerName ? (owned ? `Previous owner${ownerTitle && !/^owner$/i.test(ownerTitle) ? ` · ${ownerTitle}` : ""}` : (ownerTitle || "Owner"))
                : ownerSearch.message ?? "We haven't found the owner in public records yet"}
              {ownerSource && <> · <a href={ownerSource} target="_blank" rel="nofollow noopener noreferrer">source</a></>}
              {ownerEntry && ownerEntry.sources.length > 1 && <> · confirmed by {ownerEntry.sources.length} sources</>}
              {ownerLinkedIn && <> · <a href={ownerLinkedIn} target="_blank" rel="nofollow noopener noreferrer">LinkedIn</a></>}
            </div>
          </div>
          {/* Sale likelihood is about the owner, so it's shown only once we know who that is. */}
          {sellLabel && ownerName && <span className={`bp-sell ${Number(b.sell_score) >= 40 ? "hot" : ""}`}>{sellLabel}</span>}
        </div>
        {/* Yours only (signed in to /admin): correct the owner right here. */}
        {admin && editPeople && (editOwner ? (
          <form className="bp-fix" onSubmit={(e) => { e.preventDefault(); if (editOwner.name.trim()) fixPeople({ action: "owner", name: editOwner.name.trim(), title: editOwner.title.trim() }); }}>
            <input value={editOwner.name} onChange={(e) => setEditOwner({ ...editOwner, name: e.target.value })} placeholder="Owner's full name" aria-label="Owner's name" autoFocus />
            <input value={editOwner.title} onChange={(e) => setEditOwner({ ...editOwner, title: e.target.value })} placeholder="Title (Owner)" aria-label="Title" />
            <button className="btn primary" type="submit">Save</button>
            <button className="btn" type="button" onClick={() => setEditOwner(null)}>Cancel</button>
          </form>
        ) : (
          <button type="button" className="link-btn bp-fix-link" onClick={() => setEditOwner({ name: "", title: "Owner" })}>
            {ownerName ? "Change owner" : "Set owner"}</button>
        ))}
        {/* Contact details only once we know who the owner is. */}
        {ownerName ? (
          <ContactCard id={String(b.id)} name={b.name} owner={ownerName} ownerLinkedIn={ownerLinkedIn} embedded
            onContact={(c) => setPersonEmails(c.people ?? [])} />
        ) : !ownerSearch.done && (
          <div className="bp-owner-actions">
            <button type="button" className="btn" disabled={ownerSearch.busy} onClick={findOwner}>
              {ownerSearch.busy ? <><span className="spinner" aria-hidden /> Searching the web (up to a minute)…</> : <><Icon name="search" size={15} />{owned ? "Search the web for the previous owner" : "Search the web for the owner"}</>}
            </button>
          </div>
        )}
      </div>
      {/* Leadership: executives, VPs and managers besides the owner, most senior first (lib/leadership.ts), and a
          button to search the web for more. */}
      <div className="bp-owner">
        <div className="bp-owner-h">Leadership</div>
        {team.length > 0 ? (
          <ul className="bp-team">
            {(showTeam ? team : team.slice(0, 5)).map((p) => (
              <li key={p.name}>
                <div className="bp-team-av" aria-hidden>{initials(p.name)}</div>
                <div className="bp-team-who">
                  <div className="name">{p.name}</div>
                  <div className="src">{p.title}
                    {p.linkedin && <> · <a href={p.linkedin} target="_blank" rel="nofollow noopener noreferrer">LinkedIn</a></>}
                    {" · "}{p.url ? <a href={p.url} target="_blank" rel="nofollow noopener noreferrer">{p.sources.join(", ")}</a> : p.sources.join(", ")}
                  </div>
                  {emailOf(p.name) && (
                    <div className="bp-team-mail"><Icon name="mail" size={13} /><a href={`mailto:${emailOf(p.name)!.email}`}>{emailOf(p.name)!.email}</a>
                      {emailOf(p.name)!.predicted && <span className="muted"> · predicted</span>}</div>
                  )}
                </div>
                {admin && editPeople && (
                  <span className="bp-fix-acts">
                    <button type="button" className="link-btn" title="Make this person the owner"
                      onClick={() => fixPeople({ action: "owner", name: p.name, title: /role not listed|signs company/i.test(p.title) ? "Owner" : p.title })}>Owner</button>
                    <button type="button" className="bp-fix-x" aria-label={`Remove ${p.name}`} title="Not with this company: remove"
                      onClick={() => fixPeople({ action: "hide", name: p.name })}>✕</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="bp-owner-who"><div className="src">{execSearch.message ?? "No executives or managers found yet."}</div></div>
        )}
        {team.length > 0 && !personEmails && (
          <div className="bp-owner-who"><div className="src">
            {ownerName ? "Their emails show with the owner's contact info above." : <button type="button" className="link-btn" onClick={revealPeople}>Show their emails</button>}
          </div></div>
        )}
        {team.length > 5 && (
          <button type="button" className="link-btn bp-team-more" onClick={() => setShowTeam((v) => !v)}>
            {showTeam ? "Show fewer" : `Show all ${team.length} people`}</button>
        )}
        {team.length > 0 && execSearch.message && <div className="bp-owner-who"><div className="src">{execSearch.message}</div></div>}
        {lead.depth === "team" && (
          <div className="bp-depth team">
            <b>Has a management team.</b> Someone besides the owner runs part of the business, which buyers pay more for.
          </div>
        )}
        <div className="bp-owner-actions">
          <button type="button" className="btn" disabled={execSearch.busy} onClick={findExecutives}>
            {execSearch.busy ? <><span className="spinner" aria-hidden /> Searching the web (up to a minute)…</> : <><Icon name="search" size={15} />Search the web for executives</>}
          </button>
        </div>
      </div>
      {/* Banking: the company's lenders from PPP and SBA records (lib/business.ts getLenders). */}
      {b.lenders?.length ? (
        <div className="bp-owner">
          <div className="bp-owner-h">Banking</div>
          <ul className="bp-team">
            {b.lenders.map((l) => (
              <li key={l.key}>
                <div className="bp-team-av" aria-hidden><Icon name="bank" size={15} /></div>
                <div className="bp-team-who">
                  <div className="name">{l.name}</div>
                  <div className="src">{l.loans.join(", ")}
                    {l.borrowers > 1 && <>{" · "}<a href={`/?lender=${encodeURIComponent(l.key)}`}>{(l.borrowers - 1).toLocaleString()} other borrowers</a></>}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="bp-owner-who"><div className="src">Banks from PPP and SBA loan records.</div></div>
          <Bankers id={String(b.id)} name={b.name} city={b.city} />
        </div>
      ) : null}
      {b.property && <Building p={b.property} business={value?.mid ?? null} />}
      <PipelineBox id={String(b.id)} />

      {/* Everything on one scrolling page: the estimate, then financials, people, and public records. */}
          {b.est_method !== "branch" && (
            <div className="section">
              <h2>How we got {money(value ? value.mid : b.est_revenue_mid)}</h2>
              <div className="bp-math">
                {steps.map((st) => (
                  <div key={st.title} className={st.kind ?? ""}>
                    <div className="bp-math-row"><span>{st.title}</span><b>{st.value}</b></div>
                    {st.notes.map((n) => <div key={n} className="bp-math-note">{n}</div>)}
                  </div>
                ))}
              </div>
              <p className="disclaimer" style={{ marginTop: 8 }}>
                <Link href="/methodology">How estimates work</Link>{" · "}
                <Link href={`/correct?business=${b.id}`}>Own this business? Correct these figures</Link>
              </p>
            </div>
          )}
          {/* How the value and headcount have moved, right after how the estimate was worked out. */}
        {(() => {
          // Value over time: needs a headcount basis for today's estimate (PPP grown since, or the latest 401(k) count).
          const ppp = b.jobs_reported && !noLoan ? { year: pppYear(b.loans), employees: b.jobs_reported } : null;
          const plan = b.headcounts ?? [];
          const basisNow = b.est_method === "retirement_plan" && plan.length ? plan[plan.length - 1].employees
            : (b.est_method === "employees" || b.est_method === "blend") && b.jobs_reported ? b.jobs_reported * (Number(b.est_growth) || 1) : null;
          const points = valueHistory({ valueNow: value?.mid ?? null, employeesNow: basisNow, ppp, plan });
          return points ? <ValueChart points={points} /> : null;
        })()}
        <HeadcountChart
          ppp={b.jobs_reported && !noLoan ? { year: pppYear(b.loans), employees: b.jobs_reported } : null}
          plan={b.headcounts ?? []} revenuePerEmployee={b.revenue_per_employee} ebitdaMargin={margin} />
          <div className="section">
            <h2>What we know</h2>
            <div className="bp-known">
              {known.map(([ok, label]) => (
                <div key={label} className={ok ? "" : "no"}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2.5" aria-hidden="true"
                    stroke={ok ? "#15803d" : "#8a97a8"}>{ok ? <path d="M5 12l5 5L20 7" /> : <path d="M6 6l12 12M18 6L6 18" />}</svg>
                  {label}
                </div>
              ))}
            </div>
          </div>
          {b.transactions?.length ? (
            <div className="section">
              <h2><Icon name="briefcase" size={16} />Ownership &amp; transactions</h2>
              <ul className="deal-list">
                {b.transactions.map((t) => (
                  <li key={t.buyer}>
                    <b>{t.deal_type === "acquisition" || t.deal_type === "merger" ? `Acquired by ${t.buyer}` : `${t.deal_type[0].toUpperCase()}${t.deal_type.slice(1)} from ${t.buyer}`}</b>
                    {t.deal_date && <span className="muted"> · {new Date(t.deal_date + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short" })}</span>}
                    {t.summary && <div className="muted">{t.summary}</div>}
                    {t.source_url && <a href={t.source_url} target="_blank" rel="nofollow noopener noreferrer">Source</a>}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {b.comps === undefined && (
            <div className="section loading-more"><span className="spinner" aria-hidden /> Loading customers, comparables, banks and locations…</div>
          )}
          <CustomersSuppliers offering={src.website_offering} contracts={src.contracts} onSelect={onSelect} prospects={b.prospects ?? []} />

      {/* Financials */}
        {b.comps?.length ? (
          <div className="section">
            <h2>Compared with similar businesses nearby</h2>
            <table>
              <thead><tr><th>Business</th><th className="num">Est. revenue</th><th className="num hide-sm">Est. EBITDA</th><th className="num">Distance</th></tr></thead>
              <tbody>
                <tr className="bp-me"><td><b>{b.name}</b><div className="disclaimer" style={{ margin: 0 }}>this business</div></td>
                  <td className="num">{money(b.est_revenue_mid)}</td><td className="num hide-sm">{money(b.est_ebitda_mid)}</td><td className="num">—</td></tr>
                {(b.comps ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>
                      {onSelect
                        ? <a href={`/business/${c.id}`} onClick={(e) => { e.preventDefault(); onSelect(Number(c.id)); }}>{c.name}</a>
                        : <Link href={`/business/${c.id}`}>{c.name}</Link>}
                      <div className="disclaimer" style={{ margin: 0 }}>{c.city}{c.jobs_reported ? ` · ${c.jobs_reported} employees` : ""}</div>
                    </td>
                    <td className="num">{money(c.est_revenue_mid)}</td>
                    <td className="num hide-sm">{money(c.est_ebitda_mid)}</td>
                    <td className="num">{c.miles == null ? "—" : `${Number(c.miles).toFixed(1)} mi`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

      {/* People */}

      {/* Records */}
          {b.loans.length ? (
            <div className="section">
              <h2>PPP loans</h2>
              <table>
                <thead><tr><th>Approved</th><th>Draw</th><th className="num">Amount</th><th className="num hide-sm">Forgiven</th><th className="num">Jobs</th><th className="hide-sm">Lender</th></tr></thead>
                <tbody>
                  {b.loans.map((l) => (
                    <tr key={l.loan_number}>
                      <td>{l.date_approved ? new Date(l.date_approved).toLocaleDateString() : "—"}</td>
                      <td>{l.draw}</td><td className="num">{money(l.amount)}</td>
                      <td className="num hide-sm">{money(l.forgiveness_amount)}</td>
                      <td className="num">{l.jobs_reported ?? "—"}</td><td className="hide-sm">{l.lender}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {b.locations?.length ? (
            <div className="section">
              <h2><Icon name="map" size={16} />{b.locations.length + 1} locations</h2>
              <table><tbody>
                <tr><td><b>{b.address ?? b.city}</b></td><td>{b.city}</td><td className="num">This listing</td></tr>
                {b.locations.map((l) => (
                  <tr key={l.id}><td>{l.address ?? "—"}</td><td>{l.city}</td>
                    <td className="num">{onSelect
                      ? <a href={`/business/${l.id}`} onClick={(e) => { e.preventDefault(); onSelect(Number(l.id)); }}>View</a>
                      : <a href={`/business/${l.id}`}>View</a>}</td></tr>
                ))}
              </tbody></table>
              <p className="disclaimer">Revenue, EBITDA and value are for the whole company.</p>
            </div>
          ) : null}
          <BenefitsInsurance id={b.id} data={src.benefits_insurance} />
          <PublicRecords sources={(b.sources ?? []).filter((s) => s.source !== "benefits_insurance")} />
          {!compact && b.lat != null && <div className="minimap"><MiniMap lat={Number(b.lat)} lon={Number(b.lon)} /></div>}

    </div>
  );
}

// The building the company sits in, from the state property tax roll (lib/business.ts getProperty).
function Building({ p, business }: { p: Property; business: number | null }) {
  const sq = (n: number | null) => (n ? `${Math.round(n).toLocaleString()} sq ft` : null);
  const acres = p.land_sqft && p.land_sqft >= 43560 ? `${(p.land_sqft / 43560).toFixed(1)} acres` : sq(p.land_sqft);
  const facts = [
    p.year_built ? `Built ${p.year_built}` : null,
    p.building_sqft ? `${sq(p.building_sqft)} building` : null,
    acres ? `${acres} of land` : null,
  ].filter(Boolean);
  const owner = p.owner_is_business ? "The company appears to own its building."
    : p.owner_type === "company" && p.owner_company ? <>Owned by {p.owner_company}{p.businesses_at_address > 0 ? ", with other tenants" : ""}.</>
    : p.owner_type === "government" ? "Owned by a government body."
    : p.owner_type === "trust" ? "Owned by a trust."
    : p.owner_type === "redacted" ? "Owner not published: the state withholds owner names from its public property records."
    : "Owned by an individual.";
  return (
    <div className="bp-owner">
      <div className="bp-owner-h">The building</div>
      <ul className="bp-team">
        <li>
          <div className="bp-team-av" aria-hidden><Icon name={p.use_label === "industrial" ? "factory" : "building"} size={15} /></div>
          <div className="bp-team-who">
            <div className="name">{p.use_label === "industrial" ? "Industrial property" : "Commercial property"}
              {p.just_value ? <> · assessed at {money(p.just_value)}</> : null}</div>
            <div className="src">{[...facts, null].filter(Boolean).join(" · ")}</div>
            <div className="src">{owner}</div>
          </div>
        </li>
      </ul>
      {p.owner_is_business && p.just_value && business ? (
        <div className="bp-depth team">
          <b>Business plus real estate: about {money(business + p.just_value)}.</b> Our estimate for the business ({money(business)})
          {" "}plus the building&apos;s assessed value ({money(p.just_value)}), if the property is sold with it.
        </div>
      ) : null}
      <div className="bp-owner-who"><div className="src">From the {p.source ?? `Florida Department of Revenue property tax roll (${p.roll.slice(0, 4)})`}.
        Assessed value is the local assessor&apos;s figure for the whole parcel; in some states it runs below market value.</div></div>
    </div>
  );
}
