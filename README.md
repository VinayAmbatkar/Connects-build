# COBILDS

Expo React Native app for COBILDS — construction professional networking (feed, messages, vendors, connections, profile).

**SDK:** Expo 54 (compatible with Play Store / App Store Expo Go)

## Setup

```bash
npm install
cp .env.example .env
npm start
```

API URL is set in `.env`:

```
EXPO_PUBLIC_API_URL=https://backendcode-7jad.onrender.com/api
```

## Structure

- `app/` — Expo Router screens (onboarding, auth, tabs, stacks)
- `src/api/` — Axios API modules (one per backend domain)
- `src/features/` — Feature UI (auth, tour, onboarding)
- `src/store/` — Zustand stores (auth, signup draft, prefs)
- `src/components/` — Shared UI
- `src/theme/` — Teal design tokens

## First-run flow

Splash → 3 onboarding slides → Login / Signup (Profile → OTP → Role → Password) → Success → Demo tour → Main tabs

## Store builds

```bash
npx eas build --platform android --profile production
npx eas build --platform ios --profile production
```

Bundle IDs: `com.cobilds.com` (configured in `app.config.ts`).

## App size gate (≤ 30 MB)

Installable builds must stay under **30 MB** (APK / AAB / IPA).

```bash
# After downloading an EAS artifact:
npm run check:size -- ./path/to/app-release.apk

# Optional early warning (JS export only, default 12 MB):
npm run check:bundle-size
```

Override the limit with `MAX_APP_SIZE_MB=30`. CI runs the bundle early check on PRs; use the **App size gate** workflow (manual) with an artifact path to enforce the 30 MB installable limit.

## Builds and sharing an APK

Builds run on EAS (Expo's build service) and are signed with the app's EAS
key -- the one registered with Google, so Google Sign-In works. Each command
queues the build and prints a link; the finished build page has an
**Install** button and a download link you can send to anyone.

| Command | Backend | Output | Use for |
|---|---|---|---|
| `npm run apk:staging` | `https://stagging-backend-tcgym.ondigitalocean.app/api` | APK | Testing builds for the team and clients |
| `npm run apk:prod` | `https://cobilds.cloud.run/api` | APK | Sideloading a production-backend build |
| `npm run build:prod` | `https://cobilds.cloud.run/api` | AAB | Play Store release (auto-increments versionCode) |
| `npm run builds` | -- | -- | List the latest Android builds and their links |

The backend URL is baked in at build time from `eas.json` (`EXPO_PUBLIC_API_URL`
per profile), so a staging APK always talks to staging and a production build to
production. `preview` is kept as an alias of `staging`.

First time on a machine: `npx eas-cli login` (account `vinay_ambatkar`, org `cobilds`).

**Before sharing a staging APK**, make sure the staging backend is deployed from
the same branch as the app -- features that need new backend endpoints (e.g.
group chat, multi-select search) will fail against an older staging backend.

**Native changes** (a new native module, app icon, splash) only reach phones
through a new build -- a JS reload won't pick them up.

Installing an APK on Android: open the link on the phone, download, and allow
"Install unknown apps" for the browser when asked.
