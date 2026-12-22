// Owner execution only. Open https://el-mezaen-talkha.vercel.app/robots.txt,
// open DevTools Console, paste this entire IIFE, and inspect only its sanitized result.
// It creates one low-privilege synthetic Email/Password Auth identity and makes
// exactly two getCatalog calls. It never prints or stores credentials/tokens/data.
(async () => {
  const report = {
    project: "el-mezaen-talkha",
    accountCreated: false,
    appCheckTokenAcquired: false,
    validTokenCall: null,
    missingTokenCall: null,
    noFinancialWrites: true,
  };
  let stage = "load-public-config";
  try {
    if (location.origin !== "https://el-mezaen-talkha.vercel.app") throw new Error("WRONG_ORIGIN");
    if (!window.__FIREBASE_CONFIG__) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/firebase-config.js";
        script.onload = resolve;
        script.onerror = () => reject(new Error("PUBLIC_CONFIG_LOAD_FAILED"));
        document.head.appendChild(script);
      });
    }
    const config = window.__FIREBASE_CONFIG__;
    const siteKey = window.__APP_CHECK_SITE_KEY__;
    if (!config || config.projectId !== "el-mezaen-talkha" || !config.apiKey || !siteKey) throw new Error("PROJECT_OR_APPCHECK_CONFIG_MISMATCH");

    stage = "initialize-appcheck";
    const version = "12.19.0";
    const [{ initializeApp }, { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken }] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${version}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${version}/firebase-app-check.js`),
    ]);
    const app = initializeApp(config, `release-apcheck-${crypto.randomUUID()}`);
    const appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: false,
    });
    const appCheckResult = await getToken(appCheck, false);
    if (!appCheckResult?.token) throw new Error("APPCHECK_TOKEN_UNAVAILABLE");
    report.appCheckTokenAcquired = true;

    stage = "create-synthetic-auth-user";
    const random = new Uint8Array(30);
    crypto.getRandomValues(random);
    const suffix = [...random].map((value) => value.toString(16).padStart(2, "0")).join("");
    const email = `elmezaen-release-qa-${suffix}@example.invalid`;
    const passwordBytes = new Uint8Array(36);
    crypto.getRandomValues(passwordBytes);
    const password = [...passwordBytes].map((value) => String.fromCharCode(33 + (value % 90))).join("");
    const signup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const auth = await signup.json().catch(() => ({}));
    report.accountCreated = signup.ok;
    if (!signup.ok || !auth.idToken || !auth.localId) {
      report.accountCreateError = (auth.error?.message || `HTTP_${signup.status}`).replace(/[^A-Z0-9_:-]/gi, "_").slice(0, 80);
      return report;
    }
    report.syntheticAccountUid = auth.localId;

    const endpoint = "https://europe-west1-el-mezaen-talkha.cloudfunctions.net/getCatalog";
    const requestOnce = async (includeAppCheck) => {
      try {
        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.idToken}`,
        };
        if (includeAppCheck) headers["X-Firebase-AppCheck"] = appCheckResult.token;
        const response = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({ data: {} }),
          cache: "no-store",
        });
        const json = await response.json().catch(() => ({}));
        return {
          httpStatus: response.status,
          callableErrorCode: json.error?.status || null,
          returnedData: Object.prototype.hasOwnProperty.call(json, "result") || Object.prototype.hasOwnProperty.call(json, "data"),
        };
      } catch (error) {
        return { httpStatus: null, callableErrorCode: error?.name || "NETWORK_ERROR", returnedData: false };
      }
    };

    stage = "valid-appcheck-call";
    report.validTokenCall = await requestOnce(true);
    stage = "missing-appcheck-call";
    report.missingTokenCall = await requestOnce(false);
    report.validTokenExpected = report.validTokenCall.httpStatus >= 200 && report.validTokenCall.httpStatus < 300 && report.validTokenCall.returnedData;
    report.missingTokenExpected = report.missingTokenCall.httpStatus >= 400 && !report.missingTokenCall.returnedData;
    report.disposition = report.validTokenExpected && report.missingTokenExpected ? "PASS" : "FAIL_OR_INCONCLUSIVE";
    return report;
  } catch (error) {
    return { ...report, stage, error: error?.message || "UNEXPECTED_ERROR" };
  }
})()
