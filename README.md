# YouTube SEO Dashboard

An open-source, read-only dashboard for YouTube creators. Sign in with
Google, see your real channel analytics, your YouTube Partner Program
(monetization) progress, and which videos are the best candidates for a
title/thumbnail rework — all without ever handing over your password, and
without this app ever storing your Google credentials anywhere.

This is the hosted, multi-user counterpart to the `youtube_tool` CLI in this
same workspace: same underlying metrics and logic (see "How it works"
below), but for any channel owner, not just one person's local setup.

## Privacy & Data Handling

**There is no database in this project.** That's a deliberate architectural
choice, not a configuration detail:

- Sign-in uses Google OAuth. You never give this app your Google password —
  Google handles authentication and hands this app a scoped access token.
- That token is encrypted into your own browser's session cookie
  (NextAuth.js, JWT session strategy) and is **never written to a database,
  file, or log on the server**. The server that renders your dashboard reads
  the token out of your request's cookie, uses it to call the YouTube APIs
  on your behalf for that one request, and then forgets it.
- Sign out (or let the session expire) and the token is gone — there was
  never a durable copy anywhere to delete.
- This app only ever requests **read-only** scopes
  (`youtube.readonly`, `yt-analytics.readonly`). It cannot change your
  videos, titles, descriptions, or anything else on your channel, even if it
  wanted to — the scope to do so was never requested.
- It's open source specifically so you don't have to take any of this on
  faith — read `lib/auth.ts` and `lib/youtube.ts` yourself.

## How it works

- **Channel stats** — subscribers, total views, video count, via the
  YouTube Data API v3 `channels.list`.
- **Monetization progress** — trailing-12-month watch hours vs. the YPP
  standard threshold of 4,000 hours, subscriber count vs. 1,000, and
  trailing-90-day Shorts views vs. the 10,000,000-view Shorts path, via the
  YouTube Analytics API v2.
- **Sleeper-hit candidates** — videos with high audience retention relative
  to their view count (the best targets for a title/thumbnail rework,
  because the content clearly works once someone clicks), ranked separately
  for long-form and Shorts. This mirrors the `analyze` command in the
  sibling `youtube_tool` CLI project exactly (same metrics:
  `averageViewPercentage`, `estimatedMinutesWatched`, `views`, dimensioned
  by video).

## Local development

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Google Cloud OAuth client**

   - Go to the [Google Cloud Console](https://console.cloud.google.com/),
     create or select a project.
   - Enable the **YouTube Data API v3** and **YouTube Analytics API**.
   - Go to **APIs & Services > OAuth consent screen** and configure it:
     - User type: External (unless this is only for your own Workspace org).
     - Add the two scopes this app uses: `.../auth/youtube.readonly` and
       `.../auth/yt-analytics.readonly`.
     - Add a privacy policy URL (required for these scopes once you go past
       test users — see "Going to production" below).
   - Go to **APIs & Services > Credentials > Create Credentials > OAuth
     client ID**:
     - Application type: **Web application**.
     - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
       for local dev (add your production URL's equivalent later).
   - Copy the generated **Client ID** and **Client Secret**.

3. **Set environment variables**

   ```bash
   cp .env.local.example .env.local
   ```

   Fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from step 2, and
   generate `AUTH_SECRET`:

   ```bash
   openssl rand -base64 32
   ```

4. **Run it**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000, sign in with a Google account that owns (or
   manages) a YouTube channel, and you'll land on `/dashboard`.

## Going to production (important — read before sharing the link publicly)

While your OAuth app is in **Testing** mode in Google Cloud Console, only
the test users you explicitly add (by email, up to 100) can sign in — anyone
else sees Google's "app isn't verified" warning or is blocked outright.

To let the general public sign in, you must submit the app for **Google's
OAuth verification review**:

- Required even for the read-only scopes this app uses, because
  `yt-analytics.readonly` and `youtube.readonly` are both classified as
  "sensitive" scopes.
- You'll need: a live privacy policy URL, a hosted homepage, domain
  ownership verification, and sometimes a short demo video showing how the
  app uses each scope.
- This review is **separate from, and much lighter than**, the review for
  *write* scopes (e.g. `youtube.force-ssl`, which lets an app edit a
  channel's videos) — those are "restricted" scopes requiring an annual paid
  third-party security assessment (CASA). This app deliberately never
  requests write scopes, specifically to avoid that burden and the
  liability of being able to modify someone else's channel.
- Review typically takes some days to a few weeks. Plan for it before
  publicizing a link.

## Deploying to Vercel

1. Push this repo to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new).
3. Add the same environment variables from `.env.local` in the Vercel
   project's Settings > Environment Variables — except `NEXTAUTH_URL`,
   which Vercel sets automatically from the deployment's own URL (you can
   still set it explicitly once you have a custom domain).
4. Add your Vercel deployment's callback URL
   (`https://your-app.vercel.app/api/auth/callback/google`) to the OAuth
   client's Authorized redirect URIs in Google Cloud Console.
5. Deploy.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript
- [NextAuth.js / Auth.js v5](https://authjs.dev) — Google OAuth, JWT
  sessions, no adapter/database
- Tailwind CSS
- No database, no server-side persistence of any kind

## License

MIT — see [LICENSE](./LICENSE).
