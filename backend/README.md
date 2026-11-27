# Backend

The Express API remains a separate Node.js service and uses MongoDB for authentication, permissions, financial statements, operational data, and payment simulations.

## Configure MongoDB

Create `backend/.env` for local development:

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<database>
FRONTEND_ORIGINS=http://localhost:5173,https://financial-info-systems.vercel.app
PORT=5000
```

Keep the connection string private. On Render, set `MONGODB_URI` and `FRONTEND_ORIGINS` in the service environment instead of committing an `.env` file.

## Create the first IT administrator

From the `backend` directory, install dependencies and run the existing provisioning script:

```powershell
npm ci
npm run create-admin
```

Make sure `MONGODB_URI` points to the database where the administrator should be created. The script stores a salted password hash and prevents opening a public administrator sign-up flow.

## Run the API

```powershell
npm run dev
```

The service listens on port `5000` by default. `npm start` runs the same Express server for deployment.
