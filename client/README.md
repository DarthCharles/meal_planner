# Comal client

Mobile-first React/Vite PWA for the Meal Planner API.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The dev server passes API and Cable requests to Rails
at `http://127.0.0.1:3000`; see the [client guide](../docs/development/client.md).

The app needs the API: while Rails is unreachable, it offers a retry instead of
opening.
