# SIITS production deployment

This guide prepares an API deployment on Render and keeps the public website on Netlify. The Blueprint starts both submission windows closed. Apply it only when authorized.

## 1. Prepare the repository

- Use the sanitized source-only copy when creating a new collaboration repository. The original checkout has sensitive files in its history. For maintenance of that checkout, use `git ls-files -- data` to check whether local artifacts are still tracked.
- Preserve any local copies you need in restricted storage. If Git still tracks the data tree, run `git rm -r --cached -- data` to stage removal from the index while retaining the files on disk. Review `git diff --cached --stat` and commit the removal before connecting the repository to a host. The ignore rules also cover database sidecars, keys, backups, and private environment files. `.env.example` is safe to track.
- This leaves prior history intact. Treat the legacy key and any credentials stored in historical logs, profiles, or archives as exposed if the repository was shared. Revoke them, rotate affected credentials, and assess any previously shared submission data. Start Render with a fresh organizer key. Keep the source repository private. Coordinate any history cleanup separately.

## 2. Configure Render

1. In Render, choose **New > Blueprint**, connect the prepared repository and branch, and select `render.yaml`. Review the paid Starter web service, one instance, 5 GB disk, and disabled automatic deploys before applying.
2. Enter the exact HTTPS Netlify frontend origin as `SIITS_SITE_ORIGIN`, with no trailing slash. Render generates a fresh `SIITS_ADMIN_KEY`. Store it in the organizer credential vault and share it only with authorized organizers.
3. The build runs `python -m pip install -r requirements.txt` and the start command is `python production.py`. Waitress is the only external Python dependency. Use Python 3.11 or newer. Waitress listens on `0.0.0.0` using Render's `PORT`. Keep `python server.py` for local development.
4. Keep the disk mounted at `/var/data` and the database at `/var/data/siits/submissions.sqlite3`. The startup initializes an empty database if needed. The Render health check is `/healthz`. A healthy response is HTTP 200 with `{"status":"ok"}`. It checks the SQLite tables read-only. The production adapter exposes health, availability, and submission intake. Organizer routes and private files return HTTP 404.
5. Keep one instance. The disk and in-memory throttles assume one process. A disk-backed deploy may briefly interrupt service. Start with Starter and 5 GB, then size storage for the maximum poster count at 10 MiB per PDF, database growth, and backup headroom. Monitor memory during simultaneous uploads and exports, disk usage, and rate-limit responses. Recheck [Render pricing](https://render.com/pricing) before approving costs. [Render disk behavior](https://render.com/docs/disks) · [Blueprint reference](https://render.com/docs/blueprint-spec)

## 3. Configure Netlify

- Set `SIITS_API_ORIGIN` to the Render HTTPS service origin, without a path or trailing slash. Set `SIITS_SITE_ORIGIN` to the exact public frontend HTTPS origin. Production builds require both. The build writes same-origin rewrites for availability, RSVP intake, and poster intake into `dist/_redirects`. Confirm that Netlify publishes only `dist`.
- Keep the production backend origin out of preview contexts. For a full staging test, use a separate Render service, database, organizer key, and fixed staging frontend origin. Configure both sites' staging settings accordingly.
- Browser forms use Netlify's same-origin path. The backend publishes no CORS allowance and rejects foreign Origin headers or cross-site Fetch Metadata on write requests. Non-browser API clients can omit those headers. Verify the public rewrites forward the method, body, and Origin and preserve response status and no-store headers. Access archived records only through the authenticated API of a loopback-bound local server using a restricted database copy. Netlify documents a 26-second external proxy timeout. [Netlify rewrites and external proxies](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/)

## Environment variables

| Location | Variable | Purpose |
| --- | --- | --- |
| Render | `PORT` | Render supplies it. Local production runner defaults to 10000. |
| Render | `SIITS_DB` | Absolute path on the private persistent disk. |
| Render | `SIITS_ADMIN_KEY` | Fresh high-entropy organizer secret. The runner requires at least 32 printable ASCII characters. |
| Render and Netlify | `SIITS_SITE_ORIGIN` | Exact authorized frontend HTTPS origin on Render, and metadata and sitemap origin during the Netlify build. |
| Netlify | `SIITS_API_ORIGIN` | Exact Render HTTPS origin used for the API rewrite. |
| Render | `SIITS_REGISTRATION_ENABLED`, `SIITS_POSTERS_ENABLED` | Keep both at `0` until launch is authorized. |
| Render | `SIITS_SMTP_HOST`, `SIITS_SMTP_PORT` | SMTP relay and STARTTLS port. Defaults to 587. |
| Render | `SIITS_MAIL_FROM`, `SIITS_ORGANIZER_EMAIL` | Verified sender and authorized organizer recipient. |
| Render | `SIITS_SMTP_USER`, `SIITS_SMTP_PASSWORD` | Set together if the relay requires SMTP authentication. |

`SIITS_HOST` and `SIITS_TRUSTED_PROXY_IP` are local-server options. The Render runner fixes the bind address and uses the socket peer for rate limiting.

## 4. Back up and restore SQLite

Run the following on the Render instance from the application directory. Use restricted directories on the persistent disk and a new name for each snapshot.

```sh
umask 077
mkdir -p /var/data/backups
python db_maintenance.py backup "$SIITS_DB" "/var/data/backups/siits-$(date -u +%Y%m%d-%H%M%S).sqlite3"
```

The SQLite backup API takes a consistent snapshot even when the source is open. Submissions, PDF BLOBs, and duplicate keys are copied together. The utility checks integrity and required tables and refuses to overwrite a file. Copy completed backups to encrypted, access-controlled off-instance storage using an approved transfer method. Establish the retention schedule, access list, and restore-drill frequency. Avoid relying on volume snapshots for SQLite recovery. [Render disk restoration guidance](https://render.com/docs/disks#restoring-a-custom-database)

```sh
umask 077
python db_maintenance.py restore /var/data/backups/SELECTED.sqlite3 /var/data/siits/restored.sqlite3
```

1. First rehearse against synthetic data on a separate service. Check the public intake API and verify record counts, PDFs, and organizer status updates on the local archive API.
2. For a real recovery, disable both intake flags, pause organizer updates, and take a fresh backup of the current database if readable. Decide how to handle valid records entered after the selected snapshot.
3. Restore to a new filename on the disk. Point `SIITS_DB` to the verified new file and restart. Retain the old database and its sidecars for rollback. Avoid copying over, deleting, or moving a live database. Verify health, records, and a PDF before accepting new submissions.

## 5. Email and launch checks

Use a verified sending domain with SPF, DKIM, and DMARC configured through the provider. Paid Render instances can use SMTP STARTTLS on port 587. Keep SMTP credentials in the Render dashboard. Configure delivery first in staging and send only to explicitly authorized test mailboxes. Check receipt as well as the organizer's per-recipient send status. A stored submission receives its reference before email processing. SMTP failure does not reverse or invalidate the save. An SMTP acceptance status does not establish inbox delivery. There is no durable retry queue. A restart can leave a notification unconfirmed. Reconcile with the relay before resending. [Render SMTP limits](https://render.com/articles/can-i-send-email-over-smtp-from-render)

1. Confirm Render `/healthz` and Netlify `/api/availability` both return JSON, and availability is closed. Confirm wrong-origin browser writes are rejected and OPTIONS grants no cross-origin access.
2. On isolated staging only, use test windows and a synthetic RSVP and PDF. Exercise invalid input, duplicate entries, and upload limits. Confirm organizer routes return 404 even with a valid test key. Verify PDF authorization, status changes, exports, and wrong-key rejection on the local archive API. Confirm HTTPS and that private responses are no-store. Verify the data and PDF after a restart and deployment.
3. Confirm the approved registration plan in `conference.json`. January 8, 2027 remains the planned opening. The poster deadline is unset. Leave both flags closed until approval and staging sign-off.

## Remaining security work

- The organizer uses one shared bearer key. Restrict who has it, rotate on staff changes or exposure, and plan individual accounts and audit trails if the organizer team grows.
- Rate limits use the socket peer and are process-local. Netlify and Render proxy traffic may share limits. Test concurrent requests in staging and configure verified edge rate limiting before a busy launch. Do not trust client-supplied forwarding headers.
- Waitress caps headers at 32 KiB and upload requests at 10 MiB plus multipart overhead. The application limits individual file bytes, checks MIME, extension, and basic PDF structure. These checks are neither malware scanning nor PDF sanitization. Downloads are authorized attachments. Open submissions with an updated PDF viewer and evaluate scanning before broad collection.
- SQLite statements bind user-supplied values. CSV export guards against formula interpretation. This review is not a complete external security assessment.
- Confirm backups, access and retention policy, relay delivery, Netlify proxy behavior, and limits on the actual staging services before launch. Application logs are generic and exclude request content. Review provider access-log retention and permissions separately.

## Move from a shared key to individual organizer accounts

Use a campus-approved identity provider with MFA and short-lived sessions. Grant roles for poster review, check-in, and export, and enforce them on the API. Revoke an organizer's access when their role ends. Until that migration is complete, keep the shared key in a restricted credential vault and rotate it when membership changes. The shared key cannot identify which organizer made a change.

Record organizer identity, timestamp, action, affected reference or collection, and outcome for review changes, check-ins, exports, and access changes. Keep audit logs access-controlled with a defined retention period. Exclude credentials, uploaded PDF bytes, attendee contact details, and form bodies from those logs.

PDF validation checks size, declared type, extension, and basic structure. It does not scan for malware. Before broad public intake, consider quarantining uploads and allowing organizer downloads only after an approved scanning service clears them.
