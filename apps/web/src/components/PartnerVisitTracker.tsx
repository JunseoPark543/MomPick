"use client";

import { getDailyWebVisitKey } from "@mompick/shared";
import { useEffect } from "react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function recordPartnerVisit() {
  const host = window.location.hostname;
  if (host !== "mompik.com" && host !== "www.mompik.com") return;
  if (!supabaseUrl || !publishableKey) return;

  const key = await getDailyWebVisitKey();
  if (!key) return;
  await fetch(new URL("/rest/v1/rpc/record_web_activity", supabaseUrl), {
    method: "POST",
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ p_kind: "partner_visit", p_visit_key: key }),
    keepalive: true,
  });
}

export default function PartnerVisitTracker() {
  useEffect(() => {
    void recordPartnerVisit().catch(() => {});
  }, []);
  return null;
}
