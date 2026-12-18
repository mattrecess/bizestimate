"use client";
import { useEffect, useState } from "react";
import type { Contact } from "@/lib/contact";
import type { OwnerContact } from "@/lib/pdl";
import { askSignIn } from "@/lib/saved";
import Icon from "./Icon";

// One line of contact info: icon, the phone or email (link), and where it came from, kept on one line.
function Row({ kind, value, href, note, noteUrl }: { kind: "phone" | "mail" | "linkedin"; value: string; href: string; note: string; noteUrl?: string }) {
  return (
    <li className="c-row">
      <Icon name={kind} size={14} />
      <a className="c-val" href={href} title={value} {...(kind === "linkedin" ? { target: "_blank", rel: "nofollow noopener noreferrer" } : {})}>{value}</a>
      <span className="c-src">{noteUrl ? <a href={noteUrl} target="_blank" rel="nofollow noopener noreferrer">{note}</a> : note}</span>
    </li>
  );
}

// The owner's own contact details (their email, found or predicted from the company's format; a direct phone from
// People Data Labs; their LinkedIn), loaded on request so they aren't in the page crawlers read. The company's
// general lines aren't shown here. onContact hands the loaded details up, for the leadership emails.
export default function ContactCard({ id, name, owner, ownerLinkedIn = null, onContact, embedded = false }: {
  id: string; name: string; owner: string | null; ownerLinkedIn?: string | null; onContact?: (c: Contact) => void; embedded?: boolean;
}) {
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [contact, setContact] = useState<(Contact & { allowance?: { used: number; limit: number; plan: string } | null }) | null>(null);
  const [error, setError] = useState("");
  const [ownerInfo, setOwnerInfo] = useState<(OwnerContact & { owner: string; phonesHidden?: number; phonesBlocked?: "pro" | "terms" | null }) | null>(null);
  const [agreed, setAgreed] = useState(false);

  async function acceptTerms() {
    await fetch("/api/contact/terms", { method: "POST" }).catch(() => {});
    lookupOwner();
  }
  const [ownerState, setOwnerState] = useState<"idle" | "loading">("idle");
  const [ownerError, setOwnerError] = useState("");
  useEffect(() => { setContact(null); setState("idle"); setOwnerInfo(null); setOwnerError(""); }, [id]);

  async function lookupOwner() {
    setOwnerState("loading");
    setOwnerError("");
    try {
      const res = await fetch(`/api/contact/${id}/owner`, { method: "POST" });
      const data = await res.json();
      if (res.status === 401) { setOwnerState("idle"); askSignIn({ contactFor: name }); return; }
      if (!res.ok) throw new Error(data.error || "Couldn't look up the owner.");
      setOwnerInfo(data);
      setOwnerState("idle");
    } catch (e) {
      setOwnerError(e instanceof Error ? e.message : "Couldn't look up the owner.");
      setOwnerState("idle");
    }
  }

  async function show() {
    setState("loading");
    try {
      const res = await fetch(`/api/contact/${id}`);
      const data = await res.json();
      // Signed-in users only, so many businesses a month on the free plan (lib/reveals.ts).
      if (res.status === 401) { setState("idle"); askSignIn({ contactFor: name }); return; }
      if (res.status === 402) {
        setState("idle");
        window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: data.used, limit: data.limit, price: data.price } }));
        return;
      }
      if (data.signIn) { setState("idle"); askSignIn({ contactFor: name }); return; }
      if (!res.ok) throw new Error(data.error || "Couldn't load contact details.");
      setContact(data);
      onContact?.(data);
      setState("idle");
      // The owner's direct contacts come with them, for signed-in visitors (others are asked to sign in).
      if (owner && !data.hidden) lookupOwner();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load contact details.");
      setState("error");
    }
  }

  const first = owner ? owner.split(/\s+/)[0] : "the owner";
  const pdl = ownerInfo?.found ? ownerInfo : null;
  const ownerEmails = contact ? [
    ...contact.emails.filter((e) => e.owner).map((e) => ({ value: e.value, note: e.predicted ? "Predicted" : e.source, url: e.predicted ? undefined : e.url ?? undefined })),
    ...(pdl?.emails ?? []).map((e) => ({ value: e.value, note: "Work email", url: undefined })),
  ].filter((e, i, all) => all.findIndex((x) => x.value.toLowerCase() === e.value.toLowerCase()) === i) : [];
  const ownerPhones = (pdl?.phones ?? []).map((p) => ({ value: p.value, note: p.kind === "mobile" ? "Mobile" : "Direct" }));
  const linkedin = pdl?.linkedin ?? ownerLinkedIn;
  const fromPdl = !!(pdl?.emails.length || pdl?.phones.length);
  return (
    <div className={embedded ? "contact-card embedded" : "contact-card"}>
      <div className="contact-head">
        {!embedded && <b>Contact</b>}
        {!contact && (
          <button className="btn" onClick={show} disabled={state === "loading"}>
            {state === "loading" ? "Loading…" : "Show contact info"}
          </button>
        )}
      </div>
      {state === "error" && <p className="disclaimer">{error}</p>}
      {contact?.hidden && <p className="disclaimer">This business asked for its contact details not to be shown.</p>}
      {contact && !contact.hidden && (
        <ul className="contact-list">
          {ownerEmails.map((e) => <Row key={e.value} kind="mail" value={e.value} href={`mailto:${e.value}`} note={e.note} noteUrl={e.url} />)}
          {ownerPhones.map((p) => <Row key={p.value} kind="phone" value={p.value} href={`tel:${p.value.replace(/[^\d+]/g, "")}`} note={p.note} />)}
          {linkedin && <Row kind="linkedin" value="LinkedIn profile" href={linkedin} note="LinkedIn" />}
        </ul>
      )}
      {contact && !contact.hidden && ownerState !== "loading" && !ownerEmails.length && !ownerPhones.length && (
        <p className="disclaimer">No email or phone for {first} found yet.</p>
      )}
      {owner && contact && !contact.hidden && (
        <div className="owner-lookup">
          {ownerState === "loading" && <p className="disclaimer"><span className="spinner" aria-hidden /> Looking up {first}&apos;s direct contact…</p>}
          {pdl && pdl.phonesBlocked === "pro" && !!pdl.phonesHidden && (
            <p className="phone-gate">{pdl.phonesHidden === 1 ? "A direct phone number is" : `${pdl.phonesHidden} direct phone numbers are`} available
              with SeeBITDA Pro.</p>
          )}
          {pdl && pdl.phonesBlocked === "terms" && !!pdl.phonesHidden && (
            <div className="phone-gate terms">
              <b>Before we show phone numbers</b>
              <p>These may be personal cell phones. By continuing you agree to use them only for one-to-one
                business outreach, and:</p>
              <ul>
                <li>not to auto-dial, robocall or text them without the person&apos;s consent (TCPA);</li>
                <li>to check the National Do Not Call Registry before any sales call;</li>
                <li>to stop contacting anyone who asks you to;</li>
                <li>not to resell, share or bulk-export them.</li>
              </ul>
              <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> I agree to these terms
                and SeeBITDA&apos;s <a href="/terms" target="_blank">Terms</a></label>
              <button className="btn primary" disabled={!agreed} onClick={acceptTerms}>Show phone numbers</button>
            </div>
          )}
          {ownerError && <p className="disclaimer">{ownerError}</p>}
        </div>
      )}
      {contact && !contact.hidden && (
        <p className="c-foot">
          {ownerEmails.some((e) => e.note === "Predicted") && <>&ldquo;Predicted&rdquo; emails follow the company&apos;s own email format; not confirmed. </>}
          {fromPdl && <>Direct contacts from People Data Labs, for one-to-one outreach only. </>}
          {contact.allowance && contact.allowance.plan === "free" && <>{Math.max(contact.allowance.limit - contact.allowance.used, 0)} of {contact.allowance.limit} free lookups left this month.</>}
        </p>
      )}
    </div>
  );
}
