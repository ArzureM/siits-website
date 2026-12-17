# SIITS 2027

Website for the Southeast Innovative and Immersive Technologies Summit (SIITS), a student-led conference taking place at Clemson University on March 27, 2027.

The website provides conference information, event schedules, speaker profiles, registration, and research poster submissions.

## Tech Stack

- HTML, CSS, and JavaScript
- Canvas and SVG for interactive visuals
- Python and SQLite for the backend
- Netlify and Render for hosting

## Getting Started

Make sure you have Python 3.11+ and Node.js 20+ installed.

Run the following command from the project directory:

```sh
python server.py
```

Open http://localhost:8000 in your browser.

Windows users can also run `Start Conference.cmd`.

Refer to `.env.example` for environment variables. Registration and poster submissions are closed by default. Authorized organizers can use the archive API on a loopback-bound local server with `SIITS_ADMIN_KEY`. Submission records and PDFs are stored in the private SQLite database.

## Project Structure

| File | Description |
| --- | --- |
| `index.html` | Main website |
| `styles.css` | Styling and responsive layouts |
| `app.js` | Website interactions |
| `hero-mesh.mjs` | Interactive hero animation |
| `generate-visuals.mjs` | Generates the static headset and focus-area SVGs |
| `conference.json` | Registration and submission dates |
| `server.py` | Local backend |
| `production.py` | Production backend |
| `db_maintenance.py` | Database backup and recovery |
| `build.mjs` | Production build |

## Testing

Run the syntax checks and backend tests:

```sh
node checks.cjs
```

To generate a production build:

```sh
node build.mjs
```

Use a separate database through `SIITS_DB` when manually testing submissions. Leave SMTP unset during local development.

Run `node generate-visuals.mjs` after editing the headset or focus-area geometry to refresh the SVG assets.

## Deployment

The frontend is configured for Netlify, with the Python backend hosted separately on Render.

See the [deployment guide](docs/production-deployment.md) for configuration and setup.

## Contributing

Create a separate branch for your changes and submit a pull request when ready. Test visual changes on both desktop and mobile before submitting.

Most conference information can be updated directly in `index.html`. Registration and poster submission dates are managed in `conference.json`.

Confirm changes to the schedule, speakers, sponsors, and submission deadlines with the organizing committee before publishing.

Do not commit credentials, database files, or attendee submissions.
