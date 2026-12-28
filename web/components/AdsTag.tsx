"use client";
import Script from "next/script";
import { useEffect } from "react";

// Google Ads tag and conversions. Off unless NEXT_PUBLIC_GADS_ID (AW-...) is set in Vercel. The server sets a short-lived
// "conv" cookie when something worth counting happens (sign-up, Pro purchase, claim); this reports it once and clears it.
const ID = process.env.NEXT_PUBLIC_GADS_ID;
const LABELS: Record<string, string | undefined> = {
  signup: process.env.NEXT_PUBLIC_GADS_SIGNUP_LABEL,
  pro: process.env.NEXT_PUBLIC_GADS_PRO_LABEL,
  claim: process.env.NEXT_PUBLIC_GADS_CLAIM_LABEL,
};
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };

export default function AdsTag() {
  useEffect(() => {
    if (!ID) return;
    const m = document.cookie.match(/(?:^|; )conv=([a-z]+)/);
    if (!m) return;
    document.cookie = "conv=; Max-Age=0; path=/";
    const label = LABELS[m[1]];
    const w = window as W;
    w.dataLayer = w.dataLayer || [];
    w.gtag = w.gtag || function () { w.dataLayer!.push(arguments); }; // eslint-disable-line prefer-rest-params
    if (label) w.gtag("event", "conversion", { send_to: `${ID}/${label}`, ...(m[1] === "pro" ? { value: 99, currency: "USD" } : {}) });
  }, []);
  if (!ID) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${ID}`} strategy="afterInteractive" />
      <Script id="gads" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${ID}');`}</Script>
    </>
  );
}
