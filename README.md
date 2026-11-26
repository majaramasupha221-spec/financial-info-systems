# Pay Lesotho FIS

The current frontend is a browser-only demo. It does not require the Node backend, MongoDB, or API environment variables.

## Run locally

```powershell
cd frontend
npm install
npm run dev
```

For a static deployment such as Vercel, set the project root to `frontend`. The standard Vite build command is `npm run build`, and the output directory is `dist`. No `VITE_API_BASE_URL` setting is required.

## First use

On first visit in a browser, create the local IT administrator. Use that account to add demo users for the other dashboard roles. Customer accounts can also sign up from the sign-in page.

Accounts, balance sheets, accounting transactions, partner totals, and simulated payments are saved in that browser's local storage. They persist across reloads in the same browser profile, but are not shared with other people or devices. The local data on `localhost` is separate from the data on the deployed website. Clearing the browser's site data will erase that browser's demo.

This mode is for demonstrations only. Users can inspect or change browser data, and dashboard roles are not secure access controls. Do not enter real customer, account, or confidential financial information. Payment actions are simulations and do not transfer money.

The `backend` folder and `render.yaml` describe an optional server-side prototype; they are not used by the current browser-only frontend.
