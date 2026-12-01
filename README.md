# SIITS 2027

The Southeast Innovative and Immersive Technologies Summit is a student-led conference at Clemson University. This site publishes conference information, accepts RSVPs and poster submissions, and gives organizers private access to submissions and exports.

## Local development

Use Python 3.11 or newer and Node.js 20 or newer. The local backend uses the Python standard library and SQLite. The frontend uses HTML, CSS, JavaScript, SVG, and Canvas.

```sh
python server.py
```

Open http://localhost:8000. On Windows, you can also run `Start Conference.cmd`. Use `.env.example` as a variable reference and set values in the process environment before starting the server. The server starts intake closed. For organizer access, set a local `SIITS_ADMIN_KEY` or use the temporary key displayed in an interactive terminal. Keep SMTP unset during local testing. Set `SIITS_DB` to a separate database when testing submissions.

## Project structure

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js`, `hero-mesh.mjs` | Conference page, styles, interactions, and hero renderer |
| `conference.json` | Configurable registration and poster dates |
| `server.py`, `production.py` | Local Python server and production Waitress entry point |
| `db_maintenance.py`, `test_*.py` | SQLite backup and restore, plus regression tests |
| `build.mjs`, `netlify.toml`, `render.yaml` | Static build, Netlify frontend, and Render backend |

## Checks and deployment

Run `node checks.cjs` for JavaScript syntax checks and the backend tests. Run `node build.mjs` to generate `dist`. Tests use temporary databases and mock SMTP.

Netlify serves the static build and proxies `/api/*` to the Render service after the HTTPS origins are configured. Render installs the single dependency in `requirements.txt` and stores SQLite and private poster PDFs on its persistent disk. Follow the [production deployment guide](docs/production-deployment.md) for environment setup, backups, staging, and security.

## Contributing

Use a short branch and open a focused pull request. Include test results, plus desktop and mobile screenshots for visual changes. Store development evidence outside the repository. Keep secrets, database files, and submissions out of Git.

Update display content in `index.html` and approved submission dates in `conference.json`. Keep the program preliminary until approved. Registration is planned for January 8, 2027. The poster deadline is unset pending committee confirmation. Replace portrait templates with approved entries in display order, using the existing `.portrait-frame` markup and a lazy-loaded photo. Add a native disclosure for biographies only when approved text is available. Confirm faculty and sponsor names, affiliations, rooms, and attendee details with the committee before publishing.
