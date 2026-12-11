// Looks up supporting literature for the AI draft from PubMed (the same source as the PubMed connector),
// through NCBI's public E-utilities API. Only condition names are sent, never patient details.
// Docs: https://www.ncbi.nlm.nih.gov/books/NBK25501/
import type { EvidenceArticle, EvidenceGroup } from "./types";

const EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const TOOL = "symptom-check-prototype";
const TIMEOUT_MS = 5000;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // offline or slow: the draft still works without evidence
  }
}

/** Recent guidelines and reviews first: what a doctor would want to check against. */
export async function searchPubMed(condition: string, max = 3): Promise<EvidenceArticle[]> {
  // "Asthma exacerbation, mild to moderate" -> "Asthma exacerbation"; drop "(common cold)" style asides.
  const core = condition.replace(/\([^)]*\)/g, "").split(",")[0].replace(/[^\w\s-]/g, " ").trim();
  if (!core) return [];
  const term = `(${core}) AND (guideline[pt] OR practice guideline[pt] OR systematic review[pt] OR review[pt]) AND english[la] AND ("last 10 years"[dp])`;
  const search = await getJson<{ esearchresult?: { idlist?: string[] } }>(
    `${EUTILS}/esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=${max}&tool=${TOOL}&term=${encodeURIComponent(term)}`,
  );
  const ids = search?.esearchresult?.idlist ?? [];
  if (ids.length === 0) return [];

  const summary = await getJson<{ result?: Record<string, { title?: string; source?: string; pubdate?: string }> }>(
    `${EUTILS}/esummary.fcgi?db=pubmed&retmode=json&tool=${TOOL}&id=${ids.join(",")}`,
  );
  return ids
    .map((pmid) => {
      const r = summary?.result?.[pmid];
      if (!r?.title) return null;
      return {
        pmid,
        title: r.title.replace(/\.$/, ""),
        journal: r.source ?? "",
        year: (r.pubdate ?? "").slice(0, 4),
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      };
    })
    .filter((a): a is EvidenceArticle => a !== null);
}

/** Evidence for the top two possible conditions in a draft. */
export async function evidenceFor(conditions: string[]): Promise<EvidenceGroup[]> {
  const top = conditions.slice(0, 2);
  const groups = await Promise.all(top.map(async (condition) => ({ condition, articles: await searchPubMed(condition) })));
  return groups.filter((g) => g.articles.length > 0);
}
