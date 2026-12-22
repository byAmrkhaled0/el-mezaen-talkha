# Synthetic Account Setup for the Approved App Check Probe

No dedicated production synthetic test identity is documented in the preserved QA evidence. This does not prove that none exists; production Auth users were not enumerated.

## Preferred path: reuse an already dedicated identity

The owner confirms through the approved credential vault that an account is explicitly marked `ELMEZAEN-RELEASE-QA`, is not a customer/staff account used for operations, and can authenticate through the production web app without sending SMS. Do not paste credentials or tokens into chat, logs, reports, or command history.

## If none exists: owner-approved creation only

1. Owner approval is required before any production Auth write. In Firebase Console, confirm Email/Password is already enabled (it is owner-reported as enabled); do not change provider settings.
2. In Authentication → Users → Add user, create a dedicated non-person synthetic identity using an owner-controlled QA alias (for example `el-mezaen-release-qa+<UTC-run-id>@<owner-domain>`), a generated unique password held only in the owner's credential vault, and no real customer's phone number. This uses no SMS and adds only an Auth identity; do not create Firestore/profile records or assign admin/staff claims.
3. If sign-in requires email verification or the current security policy rejects an unverified account, stop. Do not weaken Auth settings; request owner decision for a supported synthetic identity path.
4. Sign in through the real production web app from the authorized Vercel origin so its registered App Check provider obtains a token. Do not export token values.
5. Execute exactly two read-only `getCatalog` calls: authenticated + valid App Check (expected success), then same Auth identity with the App Check header omitted (expected App Check rejection). Discard response bodies and record only timestamp, function, HTTP/callable code and active revision.
6. Do not delete, disable, or otherwise mutate the account automatically. Account cleanup is a separate owner-approved operation after the release verification is complete.

## Stop conditions

Stop if the identity is not clearly synthetic, a real SMS would be sent, provider settings would need changing, a customer profile/data record is requested, account claims/role are unclear, or either call returns unexpected data/error. Creating the identity and executing the calls require separate explicit approvals.
