# SMR-ONE deployment

## Frontend: GitHub Pages

The project is a Vite + React application. Do not publish the repository root directly as a Pages branch source. The Pages site must be built and deployed from the `dist/` artifact using GitHub Actions.

1. Open **Settings → Pages**.
2. Change **Build and deployment → Source** to **GitHub Actions**.
3. Merge the deployment workflow into `main`.
4. Check **Actions → Deploy SMR-ONE to GitHub Pages**.
5. The project site is served from `https://lamonecampa.github.io/iuran2/`.

Vite is configured with `base: '/iuran2/'`.

## Backend requirement

GitHub Pages only hosts static files. It cannot run the Express API in `server.ts`. Login, resident/admin data, payments, and live sync require the Express server to run on a Node.js host.

Set the GitHub repository variable `VITE_API_BASE_URL` to the public HTTPS origin of that backend (for example, `https://api.example.com`, without a trailing slash). The backend must allow CORS from `https://lamonecampa.github.io` and expose the existing `/api/*` routes, including `/api/events`.

Do not rely on the server's local JSON file as the only production database unless its storage is persistent and backed up. Prefer the configured Google Apps Script/Spreadsheet integration or a managed database for production data.

If `VITE_API_BASE_URL` is not configured, the landing page can still load, but API-backed features will not work.
