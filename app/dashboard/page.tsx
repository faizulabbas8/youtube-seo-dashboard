import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";
import {
  getChannelStats,
  getMonetizationProgress,
  getSleeperHitCandidates,
} from "@/lib/youtube";
import { StatCard } from "@/components/StatCard";
import { ProgressBar } from "@/components/ProgressBar";
import { CandidateList } from "@/components/CandidateList";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.accessToken) {
    redirect("/");
  }

  if (session.error === "RefreshAccessTokenError") {
    redirect("/?reauth=1");
  }

  const accessToken = session.accessToken;

  let errorMessage: string | null = null;
  let channel: Awaited<ReturnType<typeof getChannelStats>> | null = null;
  let monetization: Awaited<ReturnType<typeof getMonetizationProgress>> | null = null;
  let candidates: Awaited<ReturnType<typeof getSleeperHitCandidates>> | null = null;

  try {
    channel = await getChannelStats(accessToken);
    [monetization, candidates] = await Promise.all([
      getMonetizationProgress(accessToken, channel.subscriberCount),
      getSleeperHitCandidates(accessToken, 200),
    ]);
  } catch (e) {
    errorMessage = e instanceof Error ? e.message : "Something went wrong.";
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {channel && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={channel.thumbnailUrl}
                alt=""
                className="h-10 w-10 rounded-full"
              />
            )}
            <div>
              <h1 className="text-lg font-semibold">
                {channel?.title ?? "Your channel"}
              </h1>
              <p className="text-xs text-neutral-500">
                Read-only - nothing here is ever pushed back to YouTube.
              </p>
            </div>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="text-sm text-neutral-400 hover:text-neutral-200"
            >
              Sign out
            </button>
          </form>
        </header>

        {errorMessage && (
          <div className="rounded-xl border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
            Could not load your data: {errorMessage}
            {" "}This is usually the YouTube Data/Analytics API&apos;s own
            daily quota, not a problem with your account - try again later.
          </div>
        )}

        {channel && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Subscribers"
              value={channel.subscriberCount.toLocaleString()}
            />
            <StatCard
              label="Total views"
              value={channel.viewCount.toLocaleString()}
            />
            <StatCard
              label="Videos"
              value={channel.videoCount.toLocaleString()}
            />
          </section>
        )}

        {monetization && (
          <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-5 space-y-5">
            <h2 className="font-medium text-neutral-200">
              Monetization progress (YouTube Partner Program)
            </h2>
            <ProgressBar
              label="Subscribers"
              current={monetization.subscriberCount}
              goal={monetization.subscriberGoal}
              format={(n) => n.toLocaleString()}
            />
            <ProgressBar
              label="Watch hours, trailing 12 months"
              current={monetization.watchHoursTrailing12Months}
              goal={monetization.watchHoursGoal}
              format={(n) => `${n.toFixed(0)} hrs`}
            />
            <ProgressBar
              label="Shorts views, trailing 90 days"
              current={monetization.shortsViewsTrailing90Days}
              goal={monetization.shortsViewsGoal}
              format={(n) => n.toLocaleString()}
            />
            <p className="text-sm text-neutral-500">
              {monetization.eligibleViaWatchHours || monetization.eligibleViaShorts
                ? "You meet the YPP standard thresholds on at least one path. (Other eligibility checks - community guidelines, AdSense linkage, country availability - still apply and aren't shown here.)"
                : "You need either the watch-hours path or the Shorts-views path, plus 1,000 subscribers, to qualify for monetization."}
            </p>
          </section>
        )}

        {candidates && (
          <section className="space-y-4">
            <h2 className="font-medium text-neutral-200">
              Sleeper-hit rework candidates
            </h2>
            <p className="text-sm text-neutral-500 -mt-2">
              High retention relative to views (200+ views) - the videos most
              likely to earn more if you improve the title/thumbnail.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <CandidateList title="Long-form" candidates={candidates.longform} />
              <CandidateList title="Shorts" candidates={candidates.shorts} />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
