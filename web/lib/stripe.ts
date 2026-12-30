import { createHmac, timingSafeEqual } from "crypto";
import { sql } from "./db";
import { SITE_URL as SITE } from "./site";

// Stripe billing for SeeBITDA Pro, over Stripe's REST API (no SDK). The only setting needed is
// STRIPE_SECRET_KEY in Vercel. Everything else is made on first use and remembered in stripe_config:
//   - the Pro product and its $99/month price (lookup key below), unless STRIPE_PRICE_ID is set;
//   - the webhook endpoint (/api/stripe/webhook) and its signing secret, unless STRIPE_WEBHOOK_SECRET is set;
//   - the customer-portal settings ("Manage billing": cancel, update card, invoices).
// The plan column on users is what the rest of the site reads; webhooks keep it in step with Stripe.

export const PRO_PRICE_CENTS = 9900;
export const PRO_ANNUAL_CENTS = 99000;   // $990/year: two months free
export type Billing = "monthly" | "annual";
const LOOKUP_KEY = "seebitda_pro_monthly";
const ANNUAL_LOOKUP_KEY = "seebitda_pro_annual";

const clean = (v?: string) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
// Every environment variable whose name mentions Stripe (names are matched loosely, so a stray space or
// different spelling still counts). A live secret key wins, then a test secret key; publishable keys are ignored.
function stripeVars() {
  return Object.entries(process.env).filter(([n]) => /stripe/i.test(n) && !/webhook|price/i.test(n))
    .map(([n, v]) => ({ name: n, value: clean(v) }));
}
const secretKey = () => {
  const vars = stripeVars();
  return (vars.find((v) => /^(sk|rk)_live_/.test(v.value)) ?? vars.find((v) => /^(sk|rk)_test_/.test(v.value)))?.value ?? "";
};
export const stripeConfigured = () => !!secretKey();
export const liveMode = () => /^(sk|rk)_live_/.test(secretKey());
const kind = (k: string) => {
  const m = k.match(/^(sk|rk|pk)_(live|test)_/);
  if (!k) return "empty";
  if (!m) return "not a Stripe key";
  return `${m[1]}_${m[2]}_… (${m[1] === "pk" ? "publishable key, ignored" : m[1] === "rk" ? "restricted key" : "secret key"})`;
};
// For Admin → Users: the Stripe settings the site can see, by name, with the kind of key in each (never the key).
export function keyKind() {
  const vars = stripeVars();
  if (!vars.length) return "no Stripe settings found";
  return vars.map((v) => `"${v.name}" = ${kind(v.value)}`).join("; ");
}

type Params = Record<string, string | number | boolean | undefined | null>;

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST" | "DELETE", path: string, params: Params = {}): Promise<T> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) body.append(k, String(v));
  const qs = method === "GET" && [...body].length ? `?${body}` : "";
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, {
    method,
    headers: { authorization: `Bearer ${secretKey()}`, "content-type": "application/x-www-form-urlencoded",
      "stripe-version": "2024-06-20" },
    body: method === "GET" ? undefined : body,
    cache: "no-store",
  });
  const json = await res.json() as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${path}: ${json.error?.message ?? res.status}`);
  return json;
}

export async function billingTables() {
  await sql`create table if not exists stripe_config (key text primary key, value text not null, updated_at timestamptz not null default now())`;
  await sql`alter table users add column if not exists plan text not null default 'free'`;
  await sql`alter table users add column if not exists stripe_customer_id text`;
  await sql`alter table users add column if not exists stripe_subscription_id text`;
  await sql`alter table users add column if not exists subscription_status text`;
  await sql`alter table users add column if not exists plan_renews_at timestamptz`;
  await sql`create table if not exists stripe_events (id text primary key, type text not null, created_at timestamptz not null default now())`;
}

// stripe_config rows are kept per mode, so test-mode setup never leaks into live mode.
const cfgKey = (k: string) => `${liveMode() ? "live" : "test"}:${k}`;
async function getCfg(k: string) {
  const [r] = await sql<{ value: string }[]>`select value from stripe_config where key = ${cfgKey(k)}`;
  return r?.value ?? null;
}
async function setCfg(k: string, v: string) {
  await sql`insert into stripe_config (key, value) values (${cfgKey(k)}, ${v})
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
}

export async function proPriceId(billing: Billing = "monthly"): Promise<string> {
  if (billing === "annual") return annualPriceId();
  if (process.env.STRIPE_PRICE_ID) return process.env.STRIPE_PRICE_ID;
  const saved = await getCfg("price_id");
  if (saved) return saved;
  const found = await stripe<{ data: { id: string }[] }>("GET", "prices", { "lookup_keys[]": LOOKUP_KEY, active: true });
  let id = found.data[0]?.id;
  if (!id) {
    const product = await stripe<{ id: string }>("POST", "products", { name: "SeeBITDA Pro",
      description: "Full tables, Excel export, unlimited owner searches, and owner contact info for private companies in every state SeeBITDA covers." });
    const price = await stripe<{ id: string }>("POST", "prices", { product: product.id, currency: "usd", unit_amount: PRO_PRICE_CENTS,
      "recurring[interval]": "month", lookup_key: LOOKUP_KEY, nickname: "Pro monthly" });
    id = price.id;
  }
  await setCfg("price_id", id);
  return id;
}

// The yearly price, on the same Pro product as the monthly one (made on first use, like the monthly price).
async function annualPriceId(): Promise<string> {
  const saved = await getCfg("annual_price_id");
  if (saved) return saved;
  const found = await stripe<{ data: { id: string }[] }>("GET", "prices", { "lookup_keys[]": ANNUAL_LOOKUP_KEY, active: true });
  let id = found.data[0]?.id;
  if (!id) {
    const monthly = await stripe<{ product: string }>("GET", `prices/${await proPriceId("monthly")}`);
    const price = await stripe<{ id: string }>("POST", "prices", { product: monthly.product, currency: "usd", unit_amount: PRO_ANNUAL_CENTS,
      "recurring[interval]": "year", lookup_key: ANNUAL_LOOKUP_KEY, nickname: "Pro annual" });
    id = price.id;
  }
  await setCfg("annual_price_id", id);
  return id;
}

const WEBHOOK_EVENTS = ["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
  "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed"];

export async function webhookSecret(): Promise<string | null> {
  return process.env.STRIPE_WEBHOOK_SECRET || await getCfg("webhook_secret");
}

// Creates the webhook endpoint in Stripe if this site doesn't have one yet (its secret is only shown
// when it's created, so it's stored then). Called from Admin → Billing and before the first checkout.
export async function ensureWebhook(): Promise<string> {
  const existing = await webhookSecret();
  if (existing) return "already set up";
  if (SITE.includes("localhost")) throw new Error("Set up the webhook from the live site, not a local copy.");
  const url = `${SITE}/api/stripe/webhook`;
  const list = await stripe<{ data: { id: string; url: string }[] }>("GET", "webhook_endpoints", { limit: 100 });
  for (const w of list.data.filter((w) => w.url === url)) await stripe("DELETE", `webhook_endpoints/${w.id}`);
  const params: Params = { url, description: "SeeBITDA Pro plan sync" };
  WEBHOOK_EVENTS.forEach((e, i) => { params[`enabled_events[${i}]`] = e; });
  const w = await stripe<{ id: string; secret: string }>("POST", "webhook_endpoints", params);
  await setCfg("webhook_secret", w.secret);
  await setCfg("webhook_id", w.id);
  return "created";
}

export async function portalConfiguration(): Promise<string> {
  const saved = await getCfg("portal_config");
  if (saved) return saved;
  const c = await stripe<{ id: string }>("POST", "billing_portal/configurations", {
    "business_profile[headline]": "SeeBITDA Pro",
    "business_profile[privacy_policy_url]": `${SITE}/terms`,
    "business_profile[terms_of_service_url]": `${SITE}/terms`,
    "features[invoice_history][enabled]": true,
    "features[payment_method_update][enabled]": true,
    "features[subscription_cancel][enabled]": true,
    "features[subscription_cancel][mode]": "at_period_end",
    "features[customer_update][enabled]": true,
    "features[customer_update][allowed_updates][0]": "email",
    "features[customer_update][allowed_updates][1]": "address",
    "default_return_url": `${SITE}/account`,
  });
  await setCfg("portal_config", c.id);
  return c.id;
}

// Stripe-Signature: t=<ts>,v1=<hmac>; reject anything older than 5 minutes.
export function verifySignature(payload: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  return sigs.some((s) => s.length === want.length && timingSafeEqual(Buffer.from(s), Buffer.from(want)));
}

type Sub = { id: string; customer: string; status: string; current_period_end?: number; cancel_at_period_end?: boolean;
  items?: { data: { current_period_end?: number }[] }; metadata?: Record<string, string> };

// Pro while the subscription is active, trialing or past_due (Stripe is still retrying the card).
// Never touches "unlimited" accounts, which are set by hand.
export async function applySubscription(sub: Sub, userId?: string | number | null) {
  const pro = ["active", "trialing", "past_due"].includes(sub.status);
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
  const uid = userId ?? sub.metadata?.user_id ?? null;
  const renews = end ? new Date(end * 1000) : null;
  if (uid) {
    await sql`update users set stripe_customer_id = ${sub.customer}, stripe_subscription_id = ${sub.id},
      subscription_status = ${sub.status}, plan_renews_at = ${renews},
      plan = case when plan = 'unlimited' then plan when ${pro} then 'pro' else 'free' end
      where id = ${String(uid)}`;
  } else {
    await sql`update users set stripe_subscription_id = ${sub.id}, subscription_status = ${sub.status}, plan_renews_at = ${renews},
      plan = case when plan = 'unlimited' then plan when ${pro} then 'pro' else 'free' end
      where stripe_customer_id = ${sub.customer}`;
  }
}

export async function syncSubscription(subId: string, userId?: string | number | null) {
  const sub = await stripe<Sub>("GET", `subscriptions/${subId}`);
  await applySubscription(sub, userId);
  return sub;
}
