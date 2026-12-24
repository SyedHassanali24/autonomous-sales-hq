import { readFileSync } from 'node:fs';

export interface PullRequestReview {
  id: number;
  user?: { login?: string; type?: string } | null;
  state?: string | null;
  commit_id?: string | null;
  submitted_at?: string | null;
}

export function hasIndependentLatestApproval(
  reviews: PullRequestReview[],
  pullRequestAuthor: string,
  expectedHeadSha: string,
): boolean {
  if (!Array.isArray(reviews) || !pullRequestAuthor.trim() || !/^[0-9a-f]{40}$/.test(expectedHeadSha)) {
    return false;
  }

  const latestByReviewer = new Map<string, PullRequestReview>();
  for (const review of reviews) {
    const login = review?.user?.login?.trim();
    const submittedAt = review?.submitted_at;
    const state = review?.state?.toUpperCase();
    if (!login || !submittedAt || state === 'PENDING') continue;

    const timestamp = Date.parse(submittedAt);
    if (!Number.isFinite(timestamp)) return false;

    const current = latestByReviewer.get(login);
    const currentTimestamp = current?.submitted_at ? Date.parse(current.submitted_at) : Number.NEGATIVE_INFINITY;
    const reviewId = Number.isFinite(review.id) ? review.id : Number.NEGATIVE_INFINITY;
    const currentId = current && Number.isFinite(current.id) ? current.id : Number.NEGATIVE_INFINITY;

    if (!current || timestamp > currentTimestamp || (timestamp === currentTimestamp && reviewId > currentId)) {
      latestByReviewer.set(login, review);
    }
  }

  return [...latestByReviewer.entries()].some(([login, review]) =>
    login.toLowerCase() !== pullRequestAuthor.trim().toLowerCase() &&
    review.user?.type === 'User' &&
    review.state?.toUpperCase() === 'APPROVED' &&
    review.commit_id === expectedHeadSha,
  );
}

const [reviewsPath, pullRequestAuthor, expectedHeadSha] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    if (!reviewsPath || !pullRequestAuthor || !expectedHeadSha) {
      throw new Error('Expected arguments: <reviews-json-path> <pull-request-author> <exact-head-sha>');
    }
    const parsed: unknown = JSON.parse(readFileSync(reviewsPath, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('GitHub reviews payload must be a JSON array.');
    if (!hasIndependentLatestApproval(parsed as PullRequestReview[], pullRequestAuthor, expectedHeadSha)) {
      console.error('No independent human APPROVED review is attached to the exact current PR head.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Could not evaluate independent PR approval.');
    process.exitCode = 1;
  }
}
