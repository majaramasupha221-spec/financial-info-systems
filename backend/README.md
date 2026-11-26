# Optional backend setup

The current frontend is a browser-only demo and does not call this API. You do not need to configure, run, or deploy this backend for the app's local demo features.

The backend needs a MongoDB connection string before it can start.

1. Copy `.env.example` to `.env` in this directory.
2. Set `MONGODB_URI` in `.env` to your MongoDB Atlas connection string. Replace the placeholders with your database username, password, cluster host, and database name. URL-encode special characters in the username or password.
3. In a terminal, run `npm install` from this directory.
4. Create the first IT administrator by running `npm run create-admin`. Enter the administrator name, email, and a password when prompted. Password input is masked. The command creates the first IT administrator; if it finds an account using the former `systemAdmin` role, it upgrades that account to IT admin instead.
5. Start the API with `npm run dev` and wait for `MongoDB Connected Successfully` and `Server running on port 5000`.
6. In a second terminal, run `npm install` and `npm run dev` from the `frontend` directory. Sign in with the first administrator account.

Users and salted password hashes are stored in MongoDB. Sign-in uses an HTTP-only session cookie; dashboard roles are checked by the API, not selected in the browser. IT admin is the system administrator role: IT admins can create accounts, assign dashboard roles, disable accounts, and reset other users' passwords. At least one active IT admin must remain. Users can change their own password from their signed-in dashboard; passwords have no character-count limit, and a change signs out other active sessions.

Customers can sign up from the sign-in page and are always assigned the customer role. Public sign-up cannot grant staff or IT administrator access. Finance, operations, executive, and IT accounts are created by an IT admin.

## Deployment note

`render.yaml` can still be used to deploy this API prototype, but the current Vercel frontend does not connect to it. Deploying the API alone will not make data shared between browsers. The browser-only app stores its demo accounts and records in each visitor's local browser storage.

The API source remains available for future server-backed development. Its MongoDB connection string belongs only in the backend environment, never in the frontend or a `VITE_` variable. Payment endpoints record simulations only; they do not transfer money.
