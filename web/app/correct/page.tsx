import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import Footer from "@/components/Footer";
import { sql } from "@/lib/db";
import { money, parseDollars as dollars } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Claim your business | SeeBITDA", robots: { index: false, follow: false } };

const RELATIONSHIPS = { owner: "I own it", executive: "I'm an executive or manager there", advisor: "I'm its accountant or advisor", other: "Other" };

async function submit(form: FormData) {
  "use server";
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  if (text("website", 200)) redirect("/correct?sent=1");   // hidden field: only bots fill it in
  const id = text("business", 20);
  const [b] = /^\d+$/.test(id) ? await sql`select biz_key from businesses where id = ${id}` : [];
  if (!b) redirect("/correct?error=business");
  const email = text("email", 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`/correct?business=${id}&error=email`);
  const revenue = dollars(text("revenue", 40));
  const ebitda = dollars(text("ebitda", 40));
  const employees = Number(text("employees", 10).replace(/,/g, "")) || null;
  // Details an owner claiming the page can add (reviewed by hand in /admin/corrections before they show).
  const founded = Number(text("founded", 4)) || null;
  const claim = [
    founded && founded > 1800 && founded <= new Date().getFullYear() ? `Founded: ${founded}` : null,
    text("owner_name", 120) ? `Owner/CEO: ${text("owner_name", 120)}${text("owner_title", 60) ? ` (${text("owner_title", 60)})` : ""}` : null,
    text("site", 200) ? `Website: ${text("site", 200)}` : null,
    text("about", 600) ? `What it does: ${text("about", 600)}` : null,
  ].filter(Boolean);
  if (!revenue && !ebitda && !employees && !claim.length) redirect(`/correct?business=${id}&error=figures`);
  const rel = text("relationship", 20) in RELATIONSHIPS ? text("relationship", 20) : "other";
  const year = Number(text("year", 4)) || null;
  await sql`insert into estimate_corrections (biz_key, relationship, name, email, revenue, ebitda, employees, year, show_publicly, message)
    values (${b.biz_key}, ${rel}, ${text("name", 200) || null}, ${email}, ${revenue}, ${ebitda}, ${employees}, ${year},
            ${form.get("show_publicly") === "on"},
            ${[claim.length ? `Claimed details. ${claim.join("; ")}` : "", text("message", 4000)].filter(Boolean).join("\n\n") || null})`;
  (await cookies()).set("conv", "claim", { path: "/", maxAge: 600, sameSite: "lax", secure: true });   // Google Ads conversion (AdsTag)
  redirect(`/correct?sent=1&business=${id}`);
}

export default async function Correct({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const p = await searchParams;
  const id = /^\d+$/.test(p.business ?? "") ? p.business : "";
  const [b] = id ? await sql`select name, city, est_revenue_mid, est_ebitda_mid, jobs_reported from businesses where id = ${id}`.catch(() => []) : [];
  const lastYear = new Date().getFullYear() - 1;
  return (
    <>
      <main className="page">
        <h1>Claim your business</h1>
        {p.sent ? (
          <p>Thank you. We&apos;ll review your figures, usually within a few business days, and may email you to confirm.
            {id && <> <Link href={`/business/${id}`}>Back to the business</Link>.</>}</p>
        ) : !b ? (
          <p>Open the business on SeeBITDA and use <b>Claim it and correct these figures</b> on its page.</p>
        ) : (
          <>
            <p>For <b>{b.name}</b>{b.city ? ` (${b.city})` : ""}. We currently estimate revenue of about {money(b.est_revenue_mid)} and
              EBITDA of about {money(b.est_ebitda_mid)}.</p>
            <p>If you own or run the business, actual figures help us get it right, and help every estimate in your industry.
              <b> By default we keep your figures private</b>: they only tune our estimates and are never shown. Tick the box
              below if you&apos;d like your page to show them as verified.</p>
            {p.error === "email" && <p className="badge warn">Please enter a valid email address so we can confirm.</p>}
            {p.error === "figures" && <p className="badge warn">Please enter at least one figure or detail about the business.</p>}
            <form action={submit} className="contact-form">
              <input type="hidden" name="business" value={id} />
              <input name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: "-9999px" }} aria-hidden />
              <select name="relationship" defaultValue="owner" aria-label="Your connection to the business">
                {Object.entries(RELATIONSHIPS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <input name="name" placeholder="Your name" />
              <input name="email" type="email" placeholder="Your work email" required />
              <input name="revenue" placeholder="Annual revenue, e.g. $4.2M" inputMode="decimal" />
              <input name="ebitda" placeholder="EBITDA (optional), e.g. $650k" inputMode="decimal" />
              <input name="employees" placeholder="Employees (optional)" inputMode="numeric" />
              <input name="year" placeholder={`Year these are for, e.g. ${lastYear}`} inputMode="numeric" defaultValue={lastYear} />
              <h3>About the business (optional)</h3>
              <input name="founded" placeholder="Year founded, e.g. 1987" inputMode="numeric" />
              <input name="owner_name" placeholder="Owner or CEO's name" />
              <input name="owner_title" placeholder="Their title, e.g. President" />
              <input name="site" placeholder="Company website" />
              <textarea name="about" rows={2} placeholder="What the company does, in a sentence or two" />
              <textarea name="message" rows={3} placeholder="Anything else we should know (optional)" />
              <label className="check"><input type="checkbox" name="show_publicly" /> Show these figures on our page as verified</label>
              <button className="btn primary">Claim and send</button>
            </form>
            <p className="disclaimer">Figures are checked by hand before they&apos;re used. An email at the company&apos;s own web
              domain helps us confirm quickly.</p>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
