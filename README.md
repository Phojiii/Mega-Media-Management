# MediaFlow

Media Management & Approval Portal for Entertainment Technologies  
Owner — Muhammad Qasim Bilal, Development Lead & Project Head

## Run locally

Install Node.js 24, npm, FFprobe for video validation and FFmpeg for video thumbnails. Run `npm ci`.

For an isolated preview, run `npm run demo` and open http://127.0.0.1:3100. Sign in with admin@demo.test, dev@demo.test or review@demo.test and the demo-only password `DemoOnly-2026!`. The demo creates a new temporary database per launch, disables mail and uses fictitious release records. Never put real assets in it. Temporary files may remain until OS cleanup.

For persistent storage, use the following commands in zsh. Choose a unique 12–128 character password. Initialization refuses to overwrite existing users.

```sh
npm run build
export ADMIN_EMAIL='replace-me@example.com'
export ADMIN_NAME='Portal Administrator'
read -rs 'ADMIN_PASSWORD?Administrator password: '
export ADMIN_PASSWORD
npm run init
unset ADMIN_PASSWORD ADMIN_EMAIL ADMIN_NAME
npm start
```

Open http://127.0.0.1:3000. In Users, create separate Development and Management accounts. In Settings, check the two manual destinations before using deployments. Rebuild after frontend changes. The server reads process environment variables directly.

## Architecture and phases

1. **Foundation** — Express serves the Vite-built React client and same-origin API. SQLite stores users, roles, fixed permission grants, application settings and hashed eight-hour sessions. Passwords use scrypt. Administrators manage users, assign roles, reset passwords and control destinations. Account changes revoke sessions. Only Management has review permission. All enabled users can view both applications and preview originals.
2. **Media** — Upload a draft, review the saved details and submit it. Sharp decodes JPEG, PNG and WebP images with a 40 MP limit. FFprobe checks MP4, MOV and WebM containers and streams. FFmpeg can generate posters. Playback depends on browser codec support. Immutable files, versions and generated previews are stored in SQLite outside the web root. Metadata-only revisions reuse the same file. The application is fixed for the asset lifetime.
3. **Review** — Management opens Pending approvals, checks the preview and approves, rejects or requests revisions. Both negative decisions require a reason. Development uses New version and submits again. Every save creates a new draft, including edits after approval or publication. Earlier versions remain accessible. A new draft does not remove an earlier publication from a live app.
4. **Deployment** — Open Deployments, check the application and approved version, then start a manual release. The server checks role, target, enabled flag, current version and its approval under a SQLite write transaction. Active releases block editing and target changes. Download Release file, verify its SHA-256 against the details page, transfer it using the application's authorized production process and verify the result. Record a receipt or a failure reason. The initiating operator or an administrator can finish a locked release. Failures allow retries. The portal records operator attestations and does not contact production or independently verify receipts. Restrict external publishing access separately. A downloaded copy cannot be revoked.
5. **Audit and notifications** — Immutable audit records, requests, decisions and comments retain version links. Administrators see account events. Everyone sees media activity and in-app notifications. The UI polls every 30 seconds. Optional SMTP delivery is best effort with no persistent retries.

## Configuration

| Variable | Default and purpose |
| --- | --- |
| DATA_DIR | data under the working directory. Use the same private directory for initialization and service startup. |
| HOST, PORT | 127.0.0.1 and 3000 |
| NODE_ENV, ORIGIN | For deployment use production and the exact public HTTPS origin without a trailing slash, behind a TLS reverse proxy. Production uses Secure cookies. |
| UPLOAD_MB | 50 MiB per file, maximum 256. Match proxy body limits with room for multipart overhead. |
| FFPROBE, FFMPEG | Executable paths, defaulting to ffprobe and ffmpeg on PATH |
| SMTP_URL, MAIL_FROM | Optional server-side SMTP transport URL and sender. Use a secure transport and secret manager. |
| ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD | Bootstrap only. No production application credentials are required. |

## Verification and rollout

- `npm test` exercises API authorization, invalid files, decisions, stale versions, immutable history, target isolation, deployment locking, retry, exact bytes and session revocation.
- `TEST_VIDEO=1 npm test` adds generated container and poster tests with FFmpeg.
- `npm run test:browser` uses installed Google Chrome and Playwright with an isolated database. It checks responsive widths, navigation and a rejection-to-publication scenario.
- `npm audit --omit=dev` checks runtime dependency advisories.

This initial implementation targets a small team on one host. State polling loads all metadata and audit events. Uploads and original file reads use memory buffers. Before production, test realistic concurrency and file sizes, set proxy rate and request limits, isolate and patch media decoders, scan untrusted uploads, restrict database permissions, and verify encrypted backups and restore using SQLite's online backup facility. The local audit protections do not protect against database administrators. Consider external append-only archival. Test SMTP, TLS, account recovery and both manual publishing procedures with the responsible teams before live use.

## Category and format validation

The category picker and server use the same exact pixel sizes from [categories.js](categories.js). Still PNG, JPEG and WebP images of another size are resized to the category size on upload, fitted whole without cropping (empty space is transparent, or white for JPEG). The resized file is what gets stored, approved and released. SVGA, GIF, animated WebP, SVG and video files must already have the exact size. Previews are shown at the category size, scaled down only when the screen is too small. Old versions without verified dimensions stay available for history but require a new upload and approval before release.

| Category | Width × height in pixels |
| --- | --- |
| Frame, Badge, Seat | 300 × 300 |
| Entry Strip, User Tag | 300 × 60 |
| Profile Background | 1024 × 1540 |
| Room Frame - Part | 350 × 500 |
| Lucky Gift | 150 × 150 |
| Business Card | 1024 × 325 |
| Room Frame - HOT | 500 × 500 or 250 × 250 |
| Room Background | 850 × 1900 |

Accepted extensions are .svga (2.x only), .gif, .webp, .webm, .mov, .mp4, .png, .jpg, .jpeg and .svg. SVG graphics must be static and self-contained. SVGA validation reads the version, canvas and frame metadata from the [SVGA protobuf format](https://github.com/svga/SVGA-Format/blob/master/proto/svga.proto). SVGA previews are visual only. The Vite build isolates the SVGA decoder in a standalone worker with its own security policy. Run the browser tests when updating the player package or reverse proxy headers.
