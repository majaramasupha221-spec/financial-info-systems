# Backend setup

The backend needs a MongoDB connection string before it can start.

1. Copy `.env.example` to `.env` in this directory.
2. Set `MONGODB_URI` in `.env` to your MongoDB Atlas connection string. Replace the placeholders with your database username, password, cluster host, and database name. URL-encode special characters in the username or password.
3. In a terminal, run `npm install` from this directory.
4. Create the first IT administrator by running `npm run create-admin`. Enter the administrator name, email, and a password when prompted. Password input is masked. The command creates the first IT administrator; if it finds an account using the former `systemAdmin` role, it upgrades that account to IT admin instead.
5. Start the API with `npm run dev` and wait for `MongoDB Connected Successfully` and `Server running on port 5000`.
6. In a second terminal, run `npm install` and `npm run dev` from the `frontend` directory. Sign in with the first administrator account.

Users and salted password hashes are stored in MongoDB. Sign-in uses an HTTP-only session cookie; dashboard roles are checked by the API, not selected in the browser. IT admin is the system administrator role: IT admins can create accounts, assign dashboard roles, disable accounts, and reset other users' passwords. At least one active IT admin must remain. Users can change their own password from their signed-in dashboard; passwords have no character-count limit, and a change signs out other active sessions.

Customers can sign up from the sign-in page and are always assigned the customer role. Public sign-up cannot grant staff or IT administrator access. Finance, operations, executive, and IT accounts are created by an IT admin.

## Deploying to Vercel and Render

1. Push this project to a GitHub repository. Keep it private if you do not want the source code public, and do not commit `.env` files.
2. In Render, create a Blueprint from the repository root using `render.yaml`. Set `MONGODB_URI` to the Atlas connection string and `FRONTEND_ORIGINS` to the exact Vercel site origin (for example, `https://your-site.vercel.app`, with no trailing slash). Render sets `NODE_ENV=production`.
3. In MongoDB Atlas, allow the Render service's outbound IP addresses in the Network Access list and make sure the cluster and database user are active.
4. In Vercel, import the same repository and set the project root to `frontend`. Vercel builds with `npm run build` and publishes `dist`.
5. In Vercel project settings, add `VITE_API_BASE_URL` with the Render service URL ending in `/api` (for example, `https://your-api.onrender.com/api`), then redeploy. The same value can be used in `frontend/.env.local` for local testing.
6. Create the first IT administrator with `npm run create-admin` from `backend` after your machine can connect to Atlas. The password input is masked.

The production session cookie is configured for secure cross-site requests between Vercel and Render. The API still allows requests only from origins listed in `FRONTEND_ORIGINS`. Never put `MONGODB_URI` in Vercel or a `VITE_` variable; frontend variables are public.

For production, serve the frontend and API over HTTPS. The default CORS origins are for local development.

M-Pesa and EcoCash merchant credentials must be configured only in the backend environment. Do not put credentials in frontend environment variables or commit them. Real payments are not enabled by this authentication setup: the customer endpoint still records simulations until provider-specific official API documentation and webhook verification are implemented.

If the backend is hosted somewhere other than `http://localhost:5000`, create `frontend/.env.local` with `VITE_API_BASE_URL` set to the backend API base URL, such as `https://api.example.com/api`, and restart the frontend dev server. Set `FRONTEND_ORIGINS` on the backend to include that frontend's exact origin.
