$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'package-path-policy.psm1') -Force

$cases = @(
  @{ path='qa/local-review/phase3-offline-closure-20261207/persistent-cashier-profile-attempt03/Local State'; ext=''; name='Local State'; expected=$false },
  @{ path='qa/local-review/phase4-final-acceptance-20261208/p4-offline-profile/Default/Cookies'; ext=''; name='Cookies'; expected=$false },
  @{ path='qa/cashier-profile-talkha/IndexedDB/000001.ldb'; ext='.ldb'; name='000001.ldb'; expected=$false },
  @{ path='qa/run-1/evidence/credentials.txt'; ext='.txt'; name='credentials.txt'; expected=$true },
  @{ path='qa/run-1/screenshots/pos-mobile.png'; ext='.png'; name='pos-mobile.png'; expected=$true },
  @{ path='qa\run-1\persistent-cashier-profile-attempt03\Cookies'; ext=''; name='Cookies'; expected=$false },
  @{ path='qa/run-1/screenshots/ux-vite.err'; ext='.err'; name='ux-vite.err'; expected=$false },
  @{ path='functions/.secret.local'; ext='.local'; name='.secret.local'; expected=$false },
  @{ path='firestore-debug.log'; ext='.log'; name='firestore-debug.log'; expected=$false },
  @{ path='.tmp-uiux-tests.log'; ext='.log'; name='.tmp-uiux-tests.log'; expected=$false },
  @{ path='public/assets/premium/hero-640.webp'; ext='.webp'; name='hero-640.webp'; expected=$true },
  @{ path='dist/assets/app.js'; ext='.js'; name='app.js'; expected=$true }
)
foreach ($case in $cases) {
  $actual = Test-PackageRelativePath -RelativePath $case.path -Extension $case.ext -Name $case.name
  if ($actual -ne $case.expected) { throw "Packaging path policy failed: $($case.path); expected=$($case.expected), actual=$actual" }
}
if (-not (Test-PackageTextSafe -Content 'Sanitized emulator suite: 51/51 PASS')) { throw 'Sanitized verification evidence was rejected.' }
if (Test-PackageTextSafe -Content 'https://127.0.0.1/emulator/action?oobCode=syntheticOneTimeCode0123456789') { throw 'One-time authentication links must be excluded.' }
if (Test-PackageTextSafe -Content 'Authorization: Bearer eyJhbGciOiJub25lIn0.eyJ1aWQ6InRlc3QifQ.signature-value-012345') { throw 'Bearer credentials must be excluded.' }
if (Test-PackageTextSafe -Content '-----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----') { throw 'Private keys must be excluded.' }
Write-Output "Packaging path policy: $($cases.Count)/$($cases.Count) PASS"
Write-Output 'Packaging text privacy policy: 4/4 PASS'
