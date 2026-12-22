import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const projectId = "demo-el-mezaen-gate";
assert.equal(process.env.GCLOUD_PROJECT, projectId);
assert.ok(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST);
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { retryStaffActivation } = await import("../functions/src/index.js");
const auth = getAuth();
const db = getFirestore();
const adminUid = "qa-retry-activation-admin";
const eligibleUid = "qa-retry-activation-cashier";
const disabledUid = "qa-retry-activation-disabled";

async function ensureUser(uid, email, claims, disabled = false) {
  try { await auth.getUser(uid); }
  catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    await auth.createUser({ uid, email, disabled });
  }
  await auth.updateUser(uid, { email, disabled });
  await auth.setCustomUserClaims(uid, claims);
}

before(async () => {
  await ensureUser(adminUid, `${adminUid}@example.test`, { role: "admin", branchIds: [], permissions: [] });
  await db.doc(`users/${adminUid}`).set({ role: "admin", active: true });
  for (const [uid, disabled] of [[eligibleUid, false], [disabledUid, true]]) {
    await ensureUser(uid, `${uid}@example.test`, { role: "cashier", branchIds: ["talkha"], permissions: ["pos"], mustChangePassword: true }, disabled);
    await db.doc(`users/${uid}`).set({ role: "cashier", branchIds: ["talkha"], permissions: ["pos"], active: true, mustChangePassword: true, temporaryPasswordEnforcementVersion: 1 });
  }
});

function request(uid, role, data = {}) {
  return { auth: { uid, token: { role, auth_time: Math.floor(Date.now() / 1000), branchIds: [], permissions: [], firebase: { sign_in_provider: "password" } } }, data, rawRequest: { ip: "127.0.0.1", headers: {} } };
}

test("retryStaffActivation requires a live admin and returns a local reset link only for an eligible active account", async () => {
  const result = await retryStaffActivation.run(request(adminUid, "admin", { uid: eligibleUid }));
  assert.equal(result.ok, true);
  assert.match(result.activationLink, /127\.0\.0\.1:9099|localhost/);
  await assert.rejects(retryStaffActivation.run(request("qa-retry-activation-manager", "manager", { uid: eligibleUid })), error => error.code === "permission-denied");
  await assert.rejects(retryStaffActivation.run(request(adminUid, "admin", { uid: disabledUid })), error => error.code === "failed-precondition");
  const [eligible, disabled] = await Promise.all([auth.getUser(eligibleUid), auth.getUser(disabledUid)]);
  assert.equal(eligible.disabled, false);
  assert.equal(disabled.disabled, true);
});
