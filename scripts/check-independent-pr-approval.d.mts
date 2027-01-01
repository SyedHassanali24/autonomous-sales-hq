export interface PullRequestReview {
  id: number;
  user?: { login?: string; type?: string } | null;
  state?: string | null;
  commit_id?: string | null;
  submitted_at?: string | null;
}
export declare function hasIndependentLatestApproval(
  reviews: PullRequestReview[],
  pullRequestAuthor: string,
  expectedHeadSha: string,
): boolean;
