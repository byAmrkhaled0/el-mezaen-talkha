# Production Security Verification Procedure

Status: prepared for owner execution; no production query or endpoint invocation was performed in this task.

## Evidence already confirmed by owner (carry-forward)

- Email/Password and Phone Authentication enabled; production Vercel domain authorized.
- Web App Check registered with Fraud Defense provider; Firestore enforced (owner reported 100% verified); Storage enforced.
- Authentication App Check is Monitoring (owner reported 100% verified). This does not establish callable App Check enforcement.
- Runtime service account observed: `706014992341-compute@developer.gserviceaccount.com`, with the listed grants in owner console evidence. Grants alone do not prove effective access.
- Existing 18-query collection left callable App Check and effective IAM as UNKNOWN. Do not rerun those completed queries.

## Callable App Check: one bounded owner verification

1. In Firebase Console, open **App Check → APIs → Cloud Functions** for `el-mezaen-talkha`. Capture the per-API enforcement state and enforcement metrics. The required state is **Enforced** for the deployed callable functions. Monitoring is not a pass.
2. Use `RUN-APP-CHECK-PROBE-IN-EDGE-CONSOLE.js` from the production Vercel origin `/robots.txt` in Edge DevTools. It creates one low-privilege synthetic Email/Password identity only after obtaining a valid App Check token, then sends exactly two read-only `getCatalog` calls. It prints status/error metadata and the synthetic UID only; no password, Auth/App Check token, or catalog body is printed or persisted. No SMS, profile document, role claim, or financial write is involved.
3. Expected: valid-token request returns data; same Auth identity without `X-Firebase-AppCheck` is rejected before handler data is returned. A missing-token rejection plus valid-token success is required. If either result differs, status remains UNKNOWN/FAIL and blocks release.
4. Capture only UTC time, callable name, active revision/build identity, HTTP/callable error code, and whether response data was returned. Do not capture either token or response payload.

Both callable requests are production endpoint invocations. Run them only after separate owner approval. Do not use financial or mutating callables.

## Effective IAM

Use the preserved Cloud Run service/revision metadata and existing IAM evidence. For each of the five critical callable identities, owner-side Policy Troubleshooter or IAM Recommender/Policy Analyzer must return explicit `ALLOW`/`DENY` for the actual Cloud Run service resource and relevant `run.routes.invoke` permission, with inherited policies/conditions included. Separately evaluate runtime permissions for Firestore, Eventarc and Scheduler on their supported resources. Preserve `UNKNOWN` where the API does not support a resource or caller lacks permission; do not infer effective permission from visible bindings.

No role grants are requested. If troubleshooting returns permission denied/UNKNOWN, owner records that limitation and stops; do not change IAM to make the check pass.

## Release acceptance criteria

- Callable App Check: `Enforced`, negative no-token request rejected, positive valid-token read succeeds.
- Effective Invoker and runtime data permissions: explicit results for every critical identity and required resource; no unexplained `UNKNOWN`.
- Evidence records exact project, service, region, active revision, runtime identity, UTC time and result; tokens and customer data are excluded.
