# Compliance checklist: what the app does, and what still needs outside accounts

Status as of 2026-12-16. The app still uses made-up patients only. Nothing here makes it ready for real
patient data: the "Needs outside accounts" items must be done first.

| # | Requirement | Where it lives | Status |
|---|---|---|---|
| 1 | Biological sex at birth, separate from gender identity (SB 1188 §183.007) | `PatientProfile.sex` / `genderIdentity`; phone History "About you"; case page shows both | Built |
| 2 | Sex at birth used by AI and red flags | `lib/rules.ts` `sexSpecificFlag`, `lib/ai.ts` case text + prompt | Built |
| 3 | No credit-score or voter fields (§183.004) | `lib/store.ts` refuses to save any field named credit/voter/voting/ballot | Built |
| 4 | US-only hosting, backups, logs, AI (§183.002) | `lib/region.ts` (dashboard refuses to run outside a `us-` region), `inference_geo: "us"` on Claude calls, `railway.json` pins us-west2 | Code built. Needs: Railway volume, US backups, Anthropic BAA/ZDR |
| 5 | AI disclosure on its own screen before first visit, versioned (§552.051, §183.005) | phone `ai-notice` screen, `AI_DISCLOSURE_VERSION`, server refuses visits until the current version is accepted | Built |
| 6 | Individual doctor logins with MFA | `/login`, `/team`, `lib/accounts.ts` (scrypt passwords, authenticator-app codes) | Built |
| 7 | Write-once audit log | `lib/chainlog.ts`: append-only, hash-chained `audit.log`; `/activity` checks the chain | Built. Launch step: copy to write-once storage (e.g. S3 Object Lock) |
| 8 | 18+ check before intake | phone home screen + server `under_18` refusal | Built |
| 9 | Lab tracker: critical / abnormal / normal / overdue with deadlines | `lib/labs.ts`, `/labs`, "Mark results reviewed" | Built |
| 10 | Attestation on every lab order and prescription | checkbox required before "Order labs" and "Sign and send"; saved with name and time | Built |
| 11 | Free pharmacy choice, no featured or paid placement (Ch. 102) | alphabetical list, "Another pharmacy" free entry, neutral wording | Built |
| 12 | Pause queue and caseload cap | queue "Pause new patients" + daily cap (`DOCTOR_DAILY_CAP`, default 10) | Built |
| 13 | PCP report delivery under a BAA | printable report `/cases/[id]/pcp-report`, delivery method recorded | Partly built. Needs: secure fax or Direct messaging vendor with a BAA |
| 14 | Admin access log for founder/staff (SB 1188 access limits) | hash-chained `access.log`; staff accounts cannot open clinical pages | Built |
| 15 | No PHI in push, SMS, analytics or error logs (HIPAA, Ch. 181) | generic push text, `lib/log.ts` logs error types only, no analytics/SMS in app | Built |

## Needs outside accounts (not done in code)

- **Railway volume**: the live service has no volume, so the database, accounts and logs are wiped on each
  deploy. Add a volume mounted at `/data` and set `DATA_DIR=/data` (the current variable is misspelled `DATS_DIR`).
- **BAAs**: Railway (requires committed spend), Anthropic (API BAA, zero data retention), and the PCP delivery vendor.
- **Write-once storage** for the audit and access logs, and US-region backups.
