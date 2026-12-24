import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * @typedef {object} PullRequestReview
 * @property {number} id
 * @property {{login?: string, type?: string}|null} [user]
 * @property {string|null} [state]
 * @property {string|null} [commit_id]
 * @property {string|null} [submitted_at]
 */

/**
 * Return true only when a non-author human's latest submitted review is an
 * approval attached to the exact commit being prepared for release.
 *
 * @param {PullRequestReview[]} reviews
 * @param {string} pullRequestAuthor
 * @param {string} expectedHeadSha
 * @returns {boolean}
 */
export function hasIndependentLatestApproval(reviews, pullRequestAuthor, expectedHeadSha) {
  if (!Array.isArray(reviews) || typeof pullRequestAuthor !== 'string' ||
      !pullRequestAuthor.trim() || !/^[0-9a-f]{40}$/.test(expectedHeadSha)) {
    return false;
  }

  const latestByReviewer = new Map();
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

  // A separate latest CHANGES_REQUESTED review is an active release blocker even
  // when another reviewer has approved. A later COMMENTED or DISMISSED state
  // supersedes that reviewer's earlier change request.
  const hasUnresolvedChangeRequest = [...latestByReviewer.values()].some((review) =>
    review.state?.toUpperCase() === 'CHANGES_REQUESTED',
  );
  if (hasUnresolvedChangeRequest) return false;

  return [...latestByReviewer.entries()].some(([login, review]) =>
    login.toLowerCase() !== pullRequestAuthor.trim().toLowerCase() &&
    review.user?.type === 'User' &&
    review.state?.toUpperCase() === 'APPROVED' &&
    review.commit_id === expectedHeadSha,
  );
}

const [reviewsPath, pullRequestAuthor, expectedHeadSha] = process.argv.slice(2);
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    if (!reviewsPath || !pullRequestAuthor || !expectedHeadSha) {
      throw new Error('Expected arguments: <reviews-json-path> <pull-request-author> <exact-head-sha>');
    }
    const parsed = JSON.parse(readFileSync(reviewsPath, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('GitHub reviews payload must be a JSON array.');
    if (!hasIndependentLatestApproval(parsed, pullRequestAuthor, expectedHeadSha)) {
      console.error('No independent human APPROVED review is attached to the exact current PR head.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Could not evaluate independent PR approval.');
    process.exitCode = 1;
  }
}
