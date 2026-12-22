import {verifyBookingEligibilityContract} from './helpers/qa-historical-contracts.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [app, catalog, client, backend] = await Promise.all([
  readFile("src/app.js", "utf8"),
  readFile("src/catalog-page.js", "utf8"),
  readFile("src/firebase-client.js", "utf8"),
  readFile("functions/src/index.js", "utf8")
]);

test("public item selection does not persist a branch, checkout still reconciles",()=>{assert.doesNotMatch(catalog,/localStorage\.setItem\("mz-branch"/);assert.match(catalog,/browsingSubset\(\[item\],catalog\)/);assert.match(app,/inCheckout && !itemAvailableAtBranch/);assert.match(app,/state.cart = reconcileBranchCart\(state.cart, state.catalog, branch.id\).kept/);});

test("booking submit locks branch changes and dialog dismissal until the request resolves", () => {
  assert.match(app, /function openBranchDialog[\s\S]*bookingSubmitting/);
  assert.match(app, /function selectBranch[\s\S]*لا يمكن تغيير الفرع أثناء تأكيد الحجز/);
  assert.match(app, /function closeBooking[\s\S]*bookingSubmitting/);
  assert.match(app, /addEventListener\("cancel"[\s\S]*bookingSubmitting[\s\S]*preventDefault/);
});

test("success confirmation is bound to the server booking branch and direct booking route opens the flow", () => {
  assert.match(app, /const resultBranchId = result\.branchId \|\| bookingPayload\.branchId/);
  assert.match(app, /const successBranchName =/);
  assert.match(app, /\^\\\/booking\(\?:\\\/\|\$\)\/.test\(location\.pathname\)/);
});

test("preview coupons exclude drinks from the discountable subtotal", () => {
  assert.match(client, /const discountableLines = resolvedLines\.filter/);
  assert.match(client, /!\["drink", "inventory"\]\.includes\(line\.kind\)/);
  assert.match(client, /subtotal: discountableSubtotal/);
});

test("booking catalog failures are returned as customer-readable Arabic messages", () => {
  assert.match(backend, /function bookingCatalogErrorMessage/);
  assert.match(backend, /ITEM_UNAVAILABLE_AT_BRANCH: "إحدى الخدمات أو الباقات غير متاحة في الفرع المختار"/);
  assert.match(backend, /bookingCatalogErrorMessage\(error\)/);
});


test("booking time picker is driven by server availability rather than opening-hours guesses", () => {
  assert.match(client, /export async function getAvailableSlots/);
  assert.match(app, /const getAvailableSlots =/);
  assert.match(app, /await getAvailableSlots\(\{/);
  assert.match(app, /availabilityFingerprint\(\)/);
  assert.match(app, /جاري تحميل المواعيد المتاحة/);
  assert.doesNotMatch(app, /for \(let mins = openH \* 60 \+ openM;/);
});

test("availability and booking creation share staff eligibility rules and booked-slot data", async () => {
  assert.match(backend, /export const getAvailableSlots = onCall/);
  await verifyBookingEligibilityContract();
  assert.match(backend, /staffCanServeInterval/);
  assert.match(backend, /where\("status", "in", \["pending", "confirmed", "arrived"\]\)/);
  assert.match(backend, /activeBookingLockIds\(\{ docs: bookingSnapshot\.docs\.filter\(item => item\.id !== excludeBookingId\) \}, branchId\)/);
});

test("a slot lost in the final booking race sends the customer back to refreshed availability", () => {
  assert.match(app, /الموعد غير متاح\|slot unavailable\|time is unavailable/);
  assert.match(app, /goToStep\(3\);[\s\S]*void renderTimes\(\)/);
});
