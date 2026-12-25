import { redirect } from "next/navigation";
import { auth, signIn } from "@/lib/auth";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ reauth?: string }>;
}) {
  const session = await auth();
  if (session?.accessToken) {
    redirect("/dashboard");
  }
  const { reauth } = await searchParams;

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center px-6">
      <div className="max-w-md w-full space-y-6 text-center">
        <h1 className="text-2xl font-semibold">YouTube SEO Dashboard</h1>
        <p className="text-neutral-400 text-sm">
          Sign in with the Google account that owns your YouTube channel to
          see your real analytics, monetization progress, and which videos
          deserve a title/thumbnail rework.
        </p>

        {reauth && (
          <p className="text-sm text-amber-400">
            Your session expired - please sign in again.
          </p>
        )}

        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/dashboard" });
          }}
        >
          <button
            type="submit"
            className="w-full rounded-lg bg-white text-neutral-900 font-medium py-2.5 hover:bg-neutral-200 transition"
          >
            Sign in with Google
          </button>
        </form>

        <div className="text-xs text-neutral-500 space-y-2 pt-4 border-t border-neutral-800">
          <p>
            <strong className="text-neutral-400">
              We never store your password or your Google tokens.
            </strong>{" "}
            There is no database in this app. Your access token lives only in
            your own encrypted browser session and disappears when you sign
            out.
          </p>
          <p>
            Read-only access: we request permission to view your channel and
            analytics data. We never request, and cannot be granted, the
            ability to change anything on your channel.
          </p>
          <p>
            <a
              href="https://github.com"
              className="underline hover:text-neutral-300"
            >
              Open source
            </a>{" "}
            - read the code yourself.
          </p>
        </div>
      </div>
    </main>
  );
}
