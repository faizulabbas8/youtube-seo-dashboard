import type { SleeperHitCandidate } from "@/lib/youtube";

export function CandidateList({
  title,
  candidates,
}: {
  title: string;
  candidates: SleeperHitCandidate[];
}) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
      <h3 className="font-medium text-neutral-200 mb-3">{title}</h3>
      {candidates.length === 0 ? (
        <p className="text-sm text-neutral-500">
          No candidates yet with enough views to rank.
        </p>
      ) : (
        <ol className="space-y-2">
          {candidates.slice(0, 15).map((c) => (
            <li
              key={c.videoId}
              className="flex items-baseline gap-3 text-sm border-b border-neutral-800/60 pb-2 last:border-0 last:pb-0"
            >
              <span className="font-mono text-emerald-400 w-14 shrink-0">
                {c.averageViewPercentage.toFixed(1)}%
              </span>
              <span className="text-neutral-400 w-20 shrink-0">
                {c.views.toLocaleString()} views
              </span>
              <a
                href={`https://studio.youtube.com/video/${c.videoId}/edit`}
                target="_blank"
                rel="noreferrer"
                className="text-neutral-200 hover:underline truncate"
                title={c.title}
              >
                {c.title}
              </a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
