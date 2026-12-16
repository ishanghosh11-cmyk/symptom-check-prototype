// US-only hosting (Texas SB 1188, Health & Safety Code § 183.002): health records, backups, logs and AI
// processing must stay physically in the United States.
//
// What the code enforces:
// - The server refuses to run the app if the host says it is outside the US. Railway sets
//   RAILWAY_REPLICA_REGION (for example "us-west2" or "us-east4-eqdc4a"); on another host, set HOSTING_REGION.
// - Every AI call asks for US-only processing (inference_geo "us", in ai.ts).
// What the code can't enforce (account settings; see docs/compliance.md): the database volume, its backups and
// the hosting logs live in the same region as the service on Railway, so keep the service in a US region.
export function hostingRegion(): string | undefined {
  return process.env.RAILWAY_REPLICA_REGION || process.env.HOSTING_REGION || undefined;
}

/** A sentence saying why the server must not run here, or undefined if the region is in the US or not known (own computer). */
export function hostingRegionProblem(): string | undefined {
  const r = hostingRegion();
  if (!r) return undefined;
  return /^us[-_]/i.test(r.trim())
    ? undefined
    : `This server is running in "${r}", outside the United States. Texas law requires health records to stay in the US, so the app is switched off here. Move the service to a US region.`;
}
