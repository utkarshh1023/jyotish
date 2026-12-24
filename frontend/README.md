# consultASTRO frontend

React 19, Vite, Tailwind 4, React Three Fiber. Hindi and English. Needs the API in [`../backend`](../backend).

## Run locally
1. Start the backend on port 8080.
2. `npm install`, then `npm run dev` and open http://localhost:5173

`npm run lint`, `npm test`, `npm run build`. With the backend and `npm run preview` running, `npm run e2e` drives the whole site in Chrome; it creates data, so use an empty test database.

## Deploy on Vercel
Set the project's Root Directory to `frontend`. Then, under Environment Variables:
- `BACKEND_URL`: the backend's https address
- `PROXY_SECRET`: the same random value as on the backend

The browser only talks to this site. `api/proxy.js` passes `/api/v1/*` on to the backend, so sign-in cookies stay first-party. Uploads through the proxy are limited by Vercel to about 4.5 MB.

**Deploy the backend first.** This version does not work with the old API.

## Where things are
- `src/sky`: 3D scenes. Planet positions are computed in the browser with astronomy-engine; textures are generated, not downloaded. Devices without WebGL get a flat chart.
- `src/kundli`: charts, dasha timeline, PDF. `src/pages/admin`: the owner's dashboard. `src/pages/account`: the customer area.
- Texts, prices, sections, articles and settings come from the API and are edited at `/admin`.
