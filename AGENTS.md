# SIITS — coding agent instructions

## Scope and priorities
These instructions apply throughout the repository. Follow more specific nested instructions if present. SIITS is a student-led conference at Clemson University, scheduled for March 27, 2027. Preserve the approved conference identity and existing behavior. Make the smallest coherent change that meets the request; do not redesign unrelated sections, migrate frameworks, introduce dependencies, or change hosting without a demonstrated need and approval.

## Repository map
- `index.html`: conference content, semantic markup, navigation, registration and poster interfaces.
- `styles.css`: design tokens, responsive layout, typography, interaction states.
- `app.js`: client interactions, submission and organizer flows.
- `hero-mesh.mjs`, `hero-headset.svg`: interactive hero and fallback.
- `conference.json`: registration and poster dates; do not invent missing deadlines.
- `server.py`: local Python server; `production.py`: production adapter; `db_maintenance.py`: database maintenance.
- `checks.cjs`: JavaScript syntax checks and Python unittest suite.
- `build.mjs`, `netlify.toml`, `render.yaml`: documented production build and hosting configuration.
- Read README.md and docs/production-deployment.md before deployment-related changes. Verify current hosting rather than assuming configured hosting is live.

## Development workflow
1. Inspect git status, relevant files, existing behavior and applicable tests. Preserve user and collaborator changes.
2. Identify the root cause or acceptance criteria; use the existing HTML/CSS/JS, Canvas/SVG and Python/SQLite architecture unless a change is approved.
3. Implement a focused patch using existing naming, CSS variables, semantic markup and conventions. Keep functions cohesive; avoid unnecessary abstractions, duplicate styles and global side effects.
4. Preserve DOM IDs, anchors, data attributes and API contracts used by other components unless all affected consumers are deliberately updated.
5. Review the diff, run relevant checks and document actual results. Do not claim a test, visual review or deployment occurred if it did not.

## Design standards
- Preserve the current editorial conference identity: serif display headings, readable sans-serif body text, paper surfaces, navy/purple hero, cyan/lavender wireframe accents, and existing spacing tokens. Use the current CSS variables rather than scattering new values.
- Prefer strong hierarchy, purposeful asymmetry, restrained borders, whitespace and meaningful visuals. Avoid repetitive card grids, excessive pills, gratuitous glass effects, generic marketing copy and decoration without purpose.
- For immersive visuals, use purposeful depth, mesh motion and transitions; retain the SVG fallback, motion controls and reduced-motion support. Avoid blocking content, scroll hijacking, flashing effects and expensive animation loops.
- When given a reference website, translate its composition, motion and interaction principles into an original SIITS design; do not simply recolor the page or copy assets/layout verbatim.
- Preserve keyboard navigation, visible focus, skip links, semantic headings, labels, accessible dialogs and status messages. Target WCAG 2.2 AA; verify contrast and keyboard behavior rather than claiming compliance without an audit.
- Test narrow and wide layouts, touch controls, overflow, navigation and fallback behavior. Keep text readable and essential information accessible without animation.
- Write specific, natural conference copy. Do not invent speakers, sponsors, affiliations, dates, attendance figures or claims. Obtain committee approval for material conference information changes.

## Registration, posters and privacy
The current source implements custom RSVP/poster submission and organizer flows. The committee may transition to Microsoft Forms; confirm the approved form URLs, permissions, ownership and desired cutover before implementing. Do not build a new backend or remove existing submission/admin functionality merely because an embed is requested. Plan any retirement or migration separately, preserving existing records and approved access. For embeds provide a descriptive title, responsive layout and accessible direct-link fallback; test with a non-organizer account using synthetic data. Never publish unapproved form URLs or open submission windows without authorization.
- Keep secrets, databases, attendee records, uploaded PDFs, backups and private environment files out of Git and public build output. Use environment variables; never log credentials or personal data.
- Preserve server-side validation, authorization, origin checks, throttling, duplicate handling, upload restrictions and output escaping. Never weaken controls to make a test pass.
- Use isolated synthetic test data, a separate SIITS_DB and unset SMTP for local testing. Never test against real attendee records or send live emails without authorization.
- The deployment guide warns of sensitive material in an original checkout's history and recommends private source hosting. The current repository is public as of this review; verify whether it is the sanitized copy. If exposure is suspected, notify authorized organizers, rotate affected credentials and coordinate remediation; do not inspect or reproduce private records, rewrite history or change visibility without approval.

## Local development and verification
Prerequisites documented in README: Python 3.11+ and Node.js 20+.
- Local server: `python server.py` then http://localhost:8000 (Windows alternative: Start Conference.cmd).
- Automated checks: `node checks.cjs` (JS syntax and Python unittest).
- Production-style build: `node build.mjs` (writes dist; without API origin it is a static preview).
- For code changes run relevant tests and the build when feasible. For docs-only changes review the diff and Markdown; full runtime checks are optional unless build or behavior is affected.
- For UI changes check desktop/mobile, keyboard, reduced motion, browser console, links and affected interactions. For submission changes check closed/open states, validation, success/failure, duplicate handling and organizer authorization with isolated data.
- Report exact commands, pass/fail/not run, and limitations. Add regression tests for changed behavior where practical.

## Git and deployment
- Work on a separate descriptive branch; inspect current upstream before pushing. Use a focused commit and PR. Do not force push, reset away work, merge, change domains, alter visibility or deploy without authorization.
- The documented Netlify build runs node build.mjs and publishes only dist. Keep the public asset allowlist; never publish the repository root or private backend data.
- Documented production Netlify builds require HTTPS SIITS_API_ORIGIN and SIITS_SITE_ORIGIN; the build generates the same-origin API rewrite. Do not expose production API origins to preview contexts.
- Render configuration uses python production.py, /healthz, one instance, persistent private disk and disabled automatic deployment. Keep submission flags off until approved. Follow docs/production-deployment.md for environment, backup, restore and staging details.
- GitHub Pages may be used as a static host only if confirmed; it cannot run the Python backend. Do not change the deployment target or custom domain based on assumptions. Confirm the actual hosting setup and form strategy before changing deployment files.
- Before an authorized release, review preview, checks, public assets, API health if applicable, submission status and rollback plan. Back up data before authorized database changes. Verify the live site after release and report the actual deployment state.

## Completion report
Summarize changed files, reason for the change, verification results, remaining risks and any decisions requiring organizer approval. Distinguish local edits, commits, pushed branches, merged PRs and live deployments. Keep reports concise and factual.
