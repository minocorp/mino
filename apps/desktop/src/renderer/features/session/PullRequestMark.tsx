import { GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, type LucideIcon } from "lucide-react";
import type { PullRequest, PullRequestState } from "@mino/proto";

import { cn } from "@/lib/cn";

const MARKS: Record<PullRequestState, { icon: LucideIcon; color: string }> = {
  draft: { icon: GitPullRequestDraft, color: "text-muted-foreground" },
  open: { icon: GitPullRequest, color: "text-success" },
  merged: { icon: GitMerge, color: "text-merged" },
  closed: { icon: GitPullRequestClosed, color: "text-destructive" },
};

export function describePullRequest({ number, state }: PullRequest): string {
  return `Pull request #${number}, ${state}`;
}

export function PullRequestMark({ pullRequest }: { pullRequest: PullRequest }) {
  const { icon: Icon, color } = MARKS[pullRequest.state];
  return (
    <span role="img" aria-label={describePullRequest(pullRequest)} className={cn("flex transition-colors", color)}>
      <Icon className="size-3.5" />
    </span>
  );
}
