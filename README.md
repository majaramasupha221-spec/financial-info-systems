# Pay Lesotho FIS

The application keeps its existing Express backend and MongoDB Atlas database. The frontend and backend are deployed separately; the backend retains the existing authentication, role permissions, financial statements, partner channels, and payment-simulation routes.

## Deploy the backend to Render

The repository includes a Render blueprint in `render.yaml`. Create or update the Render service from that blueprint; it runs the service from `backend/` using `npm ci` and `node Server.js`.

Configure these backend environment variables in Render:

- `MONGODB_URI`: the MongoDB Atlas connection string. Keep it private.
- `FRONTEND_ORIGINS`: comma-separated allowed frontend origins, such as `https://financial-info-systems.vercel.app,http://localhost:5173`.
- `NODE_ENV`: `production` (set by the blueprint).

Configure MongoDB Atlas Network Access to allow the Render service's outbound connections. Prefer a static outbound IP option where available; avoid opening database access broadly without reviewing the security implications.

## Deploy the frontend to Vercel

Keep the Vercel project Root Directory set to `frontend`. Set this build-time environment variable to the Render service URL, including `/api`:

```text
VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api
```

Redeploy the frontend after setting or changing the variable. Do not put database credentials or other secrets in `VITE_` variables; frontend variables are public.

## Run locally

Start the backend in one terminal:

```powershell
cd backend
npm ci
npm run dev
```

Create `backend/.env` with `MONGODB_URI` first. The frontend's Vite development proxy sends `/api` requests to `http://localhost:5000` by default.

Start the frontend in a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

For local frontend work against a deployed API, set `VITE_API_BASE_URL` to that API's URL. Local changes may write to the connected database, so use a separate test database when possible.

Create the first IT administrator using the backend instructions. Payments are simulations only; the app does not transfer money or call real payment-provider APIs.
