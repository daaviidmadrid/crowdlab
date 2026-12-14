# CrowdLab

Mobile field data collection for Premier Padel Finals — Barcelona 2026. Record audience reactions on an iPhone, keep observations on the device while offline, and export CSV or JSON.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

With both Supabase variables unset, CrowdLab starts in local-only mode. Observations in this mode belong to the browser on that site and can be exported. They stay separate from signed-in observations and do not backfill to Supabase.

For the production build and offline shell, run `npm run build` then `npm run preview`. Service workers require HTTPS or localhost.

## Configure Supabase

1. Open the **crowdlab** project. In **SQL Editor**, run the full [supabase/schema.sql](supabase/schema.sql) in one execution. If `public.observations` already exists, inspect its columns, constraints, grants, and policies before applying a migration. The supplied transaction creates the table on an empty schema and leaves an existing table intact if the create fails.
2. In Authentication, disable **Allow new users to sign up** and use **Users → Add user** to create and confirm the observer's email and password. Verify that only authorized users exist in this project. The table restricts authenticated users to their own rows.
3. Copy [.env.example](.env.example) to `.env.local` for local development. Set `VITE_SUPABASE_URL` to the project's HTTPS URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to its publishable key. These two values are bundled into the browser application. Keep the service-role key and the observer's password out of environment files for the web build.

## Deploy on Vercel

1. Import `daaviidmadrid/crowdlab` into the intended Vercel account or team. Use the feature branch for a Preview deployment. After the pull request is merged, use `main` for Production.
2. Select **Vite** and root **./**. Use **npm ci** to install, **npm run build** to build, and **dist** as the output directory. These commands are specified in [vercel.json](vercel.json).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the Vercel environment used by the deployment. Redeploy after setting or changing them. For a local-only deployment, leave both variables unset and keep a CSV or JSON backup on the device.
4. Open the HTTPS deployment on the collection iPhone and confirm that the observer can sign in. Use the same deployment URL and browser throughout collection. Preview deployments may require signing in to Vercel before the app loads.

## Collect on an iPhone

1. Open the deployment in a regular Safari tab while online. Sign in if Supabase is configured. Leave the page open for the initial offline cache installation, then reload once while online. Keep using that tab and URL.
2. Keep the default **Test** mode and tap **Start session**. Record a neutral observation, try airplane mode and reload, then reconnect and check **Synced** when a backend is configured. Export a file and verify that it appears in Files. Delete the test record if desired and tap **End session**.
3. Select **Real** and tap **Start session**. Select the reaction and any measurements, then tap **Record observation**. **Record neutral** saves a one-tap sample with unmeasured intensity and unknown participation. Use **Start reaction** and **End reaction** only when timing a reaction.
4. For scheduled sampling, enable **2-minute reminder**. When prompted, use **Mark next as scheduled** before recording. The reminder runs while the page is active and never creates observations itself.
5. Scroll to **Recent observations** to edit or delete the last ten entries, undo the latest capture, or export the full local dataset. On iPhone, choose **Save to Files** when the share sheet opens. Tap **Sync now** when you reconnect, then check for pending records or errors before ending the session.

## Persistence and offline limits

An observation is saved in IndexedDB before synchronization. The outbox retains edits and deletions in order. **Pending** observations remain available to export, and pending deletions appear in exports as `is_deleted: true` until acknowledged. CSV and JSON include `sync_status`.

Offline reopening requires a prior successful online visit on the same origin, an installed service worker, and a retained browser cache. Sign in online first when using Supabase. Safari can remove site data, and private browsing, a different device, or a different deployment URL can have separate storage. Recent history and exports come from the current browser's data; CrowdLab does not download records saved from another browser. Keep periodic exported backups. Sync runs while the app is open and resumes on reconnection or reopening.

## Dashboard de portfolio

La aplicación de captura se abre en `/`. El análisis se abre en `/dashboard/` y usa el archivo derivado `src/dashboard/data.json`, sin conexión a Supabase.

```sh
npm ci
npm run dev
# Abre http://localhost:5173/dashboard/
```

Para regenerar los datos, conserva el export privado fuera del checkout y pasa su ruta al script.

```sh
npm run data:dashboard -- /ruta/privada/crowdlab-2026-12-14.json
npm test
npm run build
npm run preview
# Abre http://localhost:4173/dashboard/
```

El script valida los campos utilizados y la fecha local, deduplica por ID e ignora las filas de prueba o borradas. Una copia excluida prevalece sobre una copia activa con el mismo ID. Si dos copias activas discrepan en los datos de análisis, el script falla antes de escribir. Exige 401 observaciones, 48 neutrales y ninguna programada. Ordena las sesiones por su primer registro y comprueba los conteos 200, 122 y 79 antes de asociarlas con los partidos. El archivo derivado conserva solo número de sesión, instante de registro, reacción, contexto e intensidad, además de las etiquetas y la nota de cobertura parcial. El export original, los ID originales, las notas y las credenciales se quedan fuera del dashboard.

La comparación usa solo `Point finished`. Su denominador es el número de reacciones con intensidad de 1 a 5 y los neutrales se cuentan aparte. Los resultados comprobados para intensidad 4–5 son 32/117, 9/68 y 16/48, con 13, 14 y 5 neutrales respectivamente. El panel muestra indicadores, gráficos de contexto, reacción e intensidad, y la cronología. Los filtros de sesión, contexto y reacción se aplican a esas vistas. También puedes pulsar un grupo de contexto o una barra de reacción para filtrar. La comparación de fin de punto mantiene todas las sesiones como referencia. En móvil, abre el panel de filtros y desplaza la cronología horizontalmente. Selecciona un punto o usa anterior y siguiente para abrir observaciones individuales.

Las horas se muestran en `Europe/Madrid` y corresponden al momento de registro. El tercer partido tiene cobertura parcial hasta el 2–1 del segundo set. Los huecos no representan silencio y los registros no constituyen una muestra de todos los puntos.
