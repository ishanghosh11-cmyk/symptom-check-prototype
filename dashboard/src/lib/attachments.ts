// Photos and videos patients add to a visit (a rash, a swollen ankle). Files are saved on the server's disk next
// to db.json (DATA_DIR/uploads/<case id>/<file id>), never in a public folder. Only two routes hand them out:
// the patient's own (checked against their sign-in pass) and the doctor's (behind the doctor password).
//
// Prototype only: a real launch keeps these in HIPAA-eligible storage (with a BAA), encrypted, with backups.
import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { CaseError } from "./cases";
import { updateDb } from "./store";
import type { Attachment, Case } from "./types";

export const MAX_PER_VISIT = 10;
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const ROOT = path.join(process.env.DATA_DIR || path.join(process.cwd(), ".data"), "uploads");
const SAFE_ID = /^[a-z0-9-]+$/i;

function fileFor(caseId: string, attId: string): string {
  if (!SAFE_ID.test(caseId) || !SAFE_ID.test(attId)) throw new CaseError("Not found", 404, "not_found");
  return path.join(ROOT, caseId, attId);
}

/** What kind of file this really is, from its first bytes. Anything else is refused. */
export function sniff(b: Buffer): { kind: Attachment["kind"]; mime: string } | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "photo", mime: "image/jpeg" };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: "photo", mime: "image/png" };
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return { kind: "photo", mime: "image/webp" };
  if (b.toString("ascii", 4, 8) === "ftyp") {
    const brand = b.toString("ascii", 8, 12);
    if (["heic", "heix", "heim", "heis", "mif1", "msf1"].includes(brand)) return { kind: "photo", mime: "image/heic" };
    if (brand === "qt  ") return { kind: "video", mime: "video/quicktime" };
    if (["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "3gp4", "3gp5", "3gp6", "3g2a", "dash"].includes(brand))
      return { kind: "video", mime: "video/mp4" };
  }
  return null;
}

/** Saves one photo or video on a visit. The caller has already checked the visit belongs to the patient. */
export async function addAttachment(c: Case, file: File): Promise<Attachment> {
  if (c.patientClosedAt) throw new CaseError("This visit is closed. Start a new visit to send new photos.", 409, "closed");
  if ((c.attachments?.length ?? 0) >= MAX_PER_VISIT)
    throw new CaseError(`You can add up to ${MAX_PER_VISIT} photos or videos to one visit.`, 409, "too_many");
  if (file.size > MAX_VIDEO_BYTES) throw new CaseError("That file is too big. Videos can be up to 50 MB (about a minute).", 413, "too_big");

  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) throw new CaseError("Only photos (JPEG, PNG, HEIC, WebP) and videos (MP4, MOV) can be added.", 415, "bad_type");
  if (type.kind === "photo" && bytes.length > MAX_PHOTO_BYTES)
    throw new CaseError("That photo is too big. Photos can be up to 15 MB.", 413, "too_big");

  const att: Attachment = {
    id: `att-${randomBytes(9).toString("base64url").replace(/[^a-z0-9]/gi, "x")}`,
    kind: type.kind,
    mime: type.mime,
    size: bytes.length,
    at: new Date().toISOString(),
  };
  const dest = fileFor(c.id, att.id);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, bytes);

  try {
    return await updateDb((db) => {
      const live = db.cases.find((x) => x.id === c.id);
      if (!live) throw new CaseError("Case not found", 404, "not_found");
      if ((live.attachments?.length ?? 0) >= MAX_PER_VISIT)
        throw new CaseError(`You can add up to ${MAX_PER_VISIT} photos or videos to one visit.`, 409, "too_many");
      live.attachments = [...(live.attachments ?? []), att];
      live.updatedAt = att.at;
      return att;
    });
  } catch (err) {
    await fs.rm(dest, { force: true });
    throw err;
  }
}

/** Patients can take back a photo only before a doctor has opened the visit. After that it's part of the record. */
export async function removeAttachment(caseId: string, attId: string): Promise<void> {
  await updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    const list = c?.attachments ?? [];
    if (!c || !list.some((a) => a.id === attId)) throw new CaseError("Not found", 404, "not_found");
    if (c.status !== "submitted" && c.status !== "needs_info")
      throw new CaseError("Your doctor has already seen this visit, so its photos stay on your record.", 409, "locked");
    c.attachments = list.filter((a) => a.id !== attId);
    c.updatedAt = new Date().toISOString();
  });
  await fs.rm(fileFor(caseId, attId), { force: true });
}

/** Sends one file, with support for "Range" requests so videos can be scrubbed (Safari needs this). */
export async function serveAttachment(req: Request, c: Case, attId: string): Promise<Response> {
  const att = c.attachments?.find((a) => a.id === attId);
  if (!att) throw new CaseError("Not found", 404, "not_found");
  let data: Buffer;
  try {
    data = await fs.readFile(fileFor(c.id, att.id));
  } catch {
    throw new CaseError("This file is missing on the server.", 404, "not_found");
  }
  const headers: Record<string, string> = {
    "content-type": att.mime,
    "content-disposition": "inline",
    "cache-control": "private, no-store",
    "accept-ranges": "bytes",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : data.length - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : data.length - 1;
    start = Math.max(0, start);
    end = Math.min(end, data.length - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${data.length}` } });
    const part = data.subarray(start, end + 1);
    return new Response(new Uint8Array(part), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${data.length}`, "content-length": String(part.length) },
    });
  }
  return new Response(new Uint8Array(data), { headers: { ...headers, "content-length": String(data.length) } });
}

/** Removes every saved file (used when the test data is reset). */
export async function removeAllUploads(): Promise<void> {
  await fs.rm(ROOT, { recursive: true, force: true });
}
