import type {
  DuplicateCandidate,
  IssueCategory,
  IssueStatus,
} from '../../src/types/campus.ts';
import { FIELD_LIMITS } from '../config/constants.ts';
import { STOP_WORDS } from './triageConstants.ts';

/**
 * Normalizes text into lowercase meaningful content tokens for duplicate matching.
 */
export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

/**
 * Generates overlapping character trigrams for fuzzy phrase comparison.
 */
export function buildBigrams(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const grams = new Set<string>();
  for (let i = 0; i < cleaned.length - 2; i += 1) {
    grams.add(cleaned.slice(i, i + 3));
  }
  return grams;
}

/**
 * Computes set Jaccard similarity coefficient in the `[0, 1]` range.
 */
export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Evaluates incoming issue details against active workspace records and returns
 * ranked potential duplicates above the similarity threshold (excluding `Closed`).
 */
export function findDuplicateCandidates(
  input: { title: string; description: string; location: string; category: IssueCategory },
  existingIssues: Array<{
    id: string;
    title: string;
    description?: string;
    location: string;
    category: IssueCategory;
    status: IssueStatus;
  }>
): DuplicateCandidate[] {
  const inputTokens = new Set(tokenizeText(`${input.title} ${input.description}`));
  const inputTrigrams = buildBigrams(`${input.title} ${input.description}`);
  const normalizedLocation = input.location.trim().toLowerCase();

  const scored: DuplicateCandidate[] = [];

  for (const existing of existingIssues) {
    if (existing.status === 'Closed') continue;

    const existingTokens = new Set(
      tokenizeText(`${existing.title} ${existing.description ?? ''}`)
    );
    const existingTrigrams = buildBigrams(`${existing.title} ${existing.description ?? ''}`);

    const tokenSim = jaccardSimilarity(inputTokens, existingTokens);
    const trigramSim = jaccardSimilarity(inputTrigrams, existingTrigrams);
    const sameLocation =
      existing.location.trim().toLowerCase() === normalizedLocation ||
      existing.location.toLowerCase().includes(normalizedLocation) ||
      normalizedLocation.includes(existing.location.toLowerCase());
    const sameCategory = existing.category === input.category;

    const combined =
      tokenSim * 0.5 +
      trigramSim * 0.25 +
      (sameLocation ? 0.17 : 0) +
      (sameCategory ? 0.08 : 0);

    if (
      combined >= 0.34 &&
      (tokenSim >= 0.14 || (sameLocation && sameCategory && trigramSim >= 0.2))
    ) {
      scored.push({
        issueId: existing.id,
        title: existing.title.slice(0, FIELD_LIMITS.titleMax),
        location: existing.location.slice(0, FIELD_LIMITS.locationMax),
        status: existing.status,
        similarity: Number(Math.min(0.99, combined).toFixed(2)),
      });
    }
  }

  return scored
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, FIELD_LIMITS.maxDuplicateCandidates);
}
