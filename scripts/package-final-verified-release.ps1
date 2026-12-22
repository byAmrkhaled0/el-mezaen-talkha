param([string]$OutputFile = 'ELMEZAEN-FINAL-VERIFIED-RELEASE-CANDIDATE-CLOSED.zip')
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ([IO.Path]::GetFileName($OutputFile) -ne $OutputFile -or [IO.Path]::GetExtension($OutputFile) -ne '.zip') { throw 'OutputFile must be a ZIP filename located in the workspace root.' }
$Archive = Join-Path $Root $OutputFile
$Sidecar = "$Archive.sha256"
if (Test-Path -LiteralPath $Archive) { throw "Refusing to overwrite existing archive: $Archive" }
if (Test-Path -LiteralPath $Sidecar) {
  # Preserve an orphaned historical checksum when its archive is absent.
  $Sidecar = "$Archive.current.sha256"
  if (Test-Path -LiteralPath $Sidecar) { throw "Refusing to overwrite existing checksum: $Sidecar" }
}

$TempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$Stage = Join-Path $TempRoot ("elmezaen-final-qa-" + [guid]::NewGuid().ToString('N'))
$TempZip = Join-Path $TempRoot ("elmezaen-final-qa-" + [guid]::NewGuid().ToString('N') + '.zip')
$Extracted = Join-Path $TempRoot ("elmezaen-final-verify-" + [guid]::NewGuid().ToString('N'))
foreach ($Path in @($Stage,$TempZip,$Extracted)) {
  if (-not [IO.Path]::GetFullPath($Path).StartsWith($TempRoot,[StringComparison]::OrdinalIgnoreCase)) { throw 'Temporary path escaped the system temp directory.' }
}
New-Item -ItemType Directory -Path $Stage | Out-Null
Import-Module (Join-Path $PSScriptRoot 'package-path-policy.psm1') -Force

function Copy-Tree([string]$Relative) {
  $Source = Join-Path $Root $Relative
  if (-not (Test-Path -LiteralPath $Source)) { return }
  foreach ($File in (Get-ChildItem -LiteralPath $Source -File -Recurse -Force)) {
    $Rel = $File.FullName.Substring($Root.Length).TrimStart('\').Replace('\','/')
    $Parts = $Rel -split '/'
    if ($Parts | Where-Object { $_ -in @('node_modules','.git','.firebase','.cache','.local','.vite','coverage','browser-cache','playwright-report','test-results','__pycache__','tmp','temp','configstore','CacheStorage','Code Cache','GPUCache','chrome-software-before','firebase-cli-config-phase1','isolated-appdata-phase1','phase11-v2-isolated-profile') }) { continue }
    # QA browser profiles can use names such as profile-cashier-talkha rather than "profiles".
    # Exclude profile-shaped directories only below QA evidence; source folders remain eligible.
    if (-not (Test-PackageRelativePath -RelativePath $Rel -Extension $File.Extension -Name $File.Name)) { continue }
    if ($File.Name -match '^\.env($|\.(?!example))|\.tmp$|\.pyc$|\.zip$|\.tar(\.gz)?$|\.pem$|\.key$|service[-_]?account|credentials|session[-_]?cookie') { continue }
    if ($Rel -match '^(?i:qa)/' -and $File.Extension -match '(?i)^\.(md|json|csv|txt|mjs|js|ps1|html|log|xml|ya?ml)$') {
      if (-not (Test-PackageTextSafe -Content (Get-Content -LiteralPath $File.FullName -Raw))) { continue }
    }
    if ($Rel -like 'design-reference/*' -and $File.Extension -match '^\.(png|jpe?g|webp|gif|mp4|mov|pdf)$') { continue }
    if ($Rel -match '^release-evidence/.+-dist/') { continue }
    if ($File.Extension -eq '.json') {
      try { $Json = Get-Content -LiteralPath $File.FullName -Raw | ConvertFrom-Json; if ($Json.type -eq 'service_account' -or $Json.private_key -or $Json.refresh_token -or $Json.access_token) { continue } } catch {}
    }
    $Destination = Join-Path $Stage ($Rel.Replace('/',[IO.Path]::DirectorySeparatorChar))
    New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
    Copy-Item -LiteralPath $File.FullName -Destination $Destination
  }
}

function Copy-RequiredFile([string]$Relative) {
  $Source = Join-Path $Root $Relative
  if (-not (Test-Path -LiteralPath $Source -PathType Leaf)) { throw "Required package file is missing: $Relative" }
  $Destination = Join-Path $Stage $Relative
  New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
  Copy-Item -LiteralPath $Source -Destination $Destination
}

try {
  $RequiredRootFiles = @(
    'index.html','review-fixtures.js','FUNCTIONS-DEPLOY-CANDIDATE.json','RELEASE_DEPLOYMENT_INVENTORY.json',
    'package.json','package-lock.json','functions/package.json','functions/package-lock.json',
    'firebase.json','firestore.rules','storage.rules','firestore.indexes.json','vercel.json',
    'vite.config.js','vite.local.config.mjs','vite.ux-preview.config.mjs','functions/.env.example',
    'scripts/premium-assets.manifest.json','scripts/package-path-policy.psm1','scripts/package-path-policy.test.ps1','DEPLOY_RELEASE.ps1','RUN_LOCAL_REVIEW.ps1',
    'QA-ACCEPTANCE-MATRIX-PHASE4.md','QA-ACCEPTANCE-CHECKLIST.md','RELEASE-STATUS.md','MASTER-BACKLOG.md',
    'HANDOFF.md','PHASE-3-REPORT.md','PHASE-4-REPORT.md','FINAL-QA-REPORT.md','FINAL-DELIVERY-SPRINT-REPORT.md','INDEPENDENT-REVIEW-V2-CLOSURE.md',
    'PRODUCTION-READINESS.md','DEPLOYMENT-PLAN.md','dist/.vite/manifest.json'
  )
  foreach ($Relative in $RequiredRootFiles) { Copy-RequiredFile $Relative }
  $FunctionCandidate = Get-Content -LiteralPath (Join-Path $Stage 'FUNCTIONS-DEPLOY-CANDIDATE.json') -Raw | ConvertFrom-Json
  if ($FunctionCandidate.approvalStatus -ne 'PENDING_OWNER_REVIEW') { throw 'Functions candidate must remain fail-closed at PENDING_OWNER_REVIEW.' }
  if (-not (Select-String -LiteralPath (Join-Path $Stage 'RELEASE-STATUS.md') -Pattern 'NO-GO' -Quiet)) { throw 'Release status must retain the current NO-GO recommendation.' }

  $Directories = @('about','account','admin','booking','branches','celebrities','dist','docs','functions','gallery','hair-systems','login','news','packages','public','results','reviews','services','src','team','worker','tests','scripts','qa-only','qa-tools','qa')
  foreach ($Directory in $Directories) { Copy-Tree $Directory }

  # Keep authentic compact historical baselines; generated old dist trees, raw logs and screenshots stay excluded.
  foreach ($File in (Get-ChildItem -LiteralPath (Join-Path $Root 'release-evidence') -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)(prior.*manifest|prior-manifest|phase0-baseline|visual-baseline)' })) {
    $Relative = $File.FullName.Substring($Root.Length).TrimStart('\')
    $Destination = Join-Path $Stage $Relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
    Copy-Item -LiteralPath $File.FullName -Destination $Destination
  }

  $AssetManifestPath = Join-Path $Root 'scripts/premium-assets.manifest.json'
  # In Windows PowerShell 5.1 ConvertFrom-Json already enumerates a JSON array
  # into pipeline output. Wrapping that pipeline in @() creates one nested array,
  # making each asset path an Object[] and breaking Join-Path.
  $AssetManifest = Get-Content -LiteralPath $AssetManifestPath -Raw | ConvertFrom-Json
  if ($AssetManifest.Count -eq 0) { throw 'Premium asset manifest is empty.' }
  $AssetPaths = @($AssetManifest | ForEach-Object { [string]$_.path })
  if (@($AssetPaths | Select-Object -Unique).Count -ne $AssetPaths.Count) { throw 'Premium asset manifest contains duplicate paths.' }
  foreach ($Asset in $AssetManifest) {
    $SourceAsset = Join-Path $Root $Asset.path
    if (-not (Test-Path -LiteralPath $SourceAsset -PathType Leaf)) { throw "Manifest source asset missing: $($Asset.path)" }
    $DistRelative = $Asset.path -replace '^public/',''
    $DistAsset = Join-Path $Root (Join-Path 'dist' $DistRelative)
    if (-not (Test-Path -LiteralPath $DistAsset -PathType Leaf)) { throw "Required built asset missing from dist: dist/$DistRelative. Run the approved production build before packaging." }
  }
  $Validator = Join-Path $Root 'scripts/validate-function-inventory.mjs'
  if (-not (Test-Path -LiteralPath $Validator -PathType Leaf)) { throw 'Required Functions inventory validator is missing.' }

  # Preserve sanitized settings templates and all release-critical root reports/configuration.
  $OptionalRootFiles = @(
    '.firebaserc.example','.gitignore','404.html','README_AR.md','firebase.local-review.json','firebase.qa.json',
    'firebase.operations.qa.json','firebase.operations-gate.qa.json','firebase.delivery-gates.qa.json','firebase.final-ai.qa.json',
    'firebase.target-lock.qa.json','firebase.targets.qa.json','firebase.phase3-isolated.qa.json','firebase.phase4a-local-review.json','firebase.phase4b-isolated.json',
    'PERFORMANCE-COMPARISON.md','ENGINEERING-FIX-REPORT.md','QA-HANDOVER.md','QA-ENVIRONMENT-RECOVERY.md',
    'PHASE-2-REPORT.md','PHASE-2-CLOSURE-REPORT.md','PHASE-3-REPORT.md','PHASE-4-REPORT.md','FINAL-QA-REPORT.md',
    'FINAL-DELIVERY-SPRINT-REPORT.md','FUNCTIONS-DEPLOY-CANDIDATE.json','RELEASE_DEPLOYMENT_INVENTORY.json'
  )
  foreach ($Relative in $OptionalRootFiles) {
    $Source = Join-Path $Root $Relative
    if (Test-Path -LiteralPath $Source -PathType Leaf) {
      $Destination = Join-Path $Stage $Relative
      New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
      Copy-Item -LiteralPath $Source -Destination $Destination -Force
    }
  }

  $ManifestRelative = 'PACKAGE-SHA256SUMS.txt'
  $ManifestPath = Join-Path $Stage $ManifestRelative
  $HashLines = [Collections.Generic.List[string]]::new()
  foreach ($File in (Get-ChildItem -LiteralPath $Stage -File -Recurse -Force | Sort-Object FullName)) {
    $Relative = $File.FullName.Substring($Stage.Length).TrimStart('\').Replace('\','/')
    $Hash = (Get-FileHash -LiteralPath $File.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $HashLines.Add("$Hash  $Relative")
  }
  $HashLines | Set-Content -LiteralPath $ManifestPath -Encoding utf8

  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $ArchiveStream = [IO.File]::Open($TempZip,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
  try {
    $Zip = [IO.Compression.ZipArchive]::new($ArchiveStream,[IO.Compression.ZipArchiveMode]::Create,$false)
    try {
      foreach ($File in (Get-ChildItem -LiteralPath $Stage -File -Recurse -Force)) {
        $Relative = $File.FullName.Substring($Stage.Length).TrimStart('\').Replace('\','/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip,$File.FullName,$Relative,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
      }
    } finally { $Zip.Dispose() }
  } finally { $ArchiveStream.Dispose() }

  $Zip = [IO.Compression.ZipFile]::OpenRead($TempZip)
  try {
    $Entries = @{}
    foreach ($Entry in $Zip.Entries) {
      if ($Entry.FullName.Contains('\')) { throw "Non-portable ZIP path: $($Entry.FullName)" }
      $Entries[$Entry.FullName] = $Entry
    }
    $ManifestEntry = $Entries[$ManifestRelative]
    if (-not $ManifestEntry) { throw 'Internal SHA256 manifest is missing.' }
    $Reader = [IO.StreamReader]::new($ManifestEntry.Open())
    try { $ManifestText = $Reader.ReadToEnd() } finally { $Reader.Dispose() }
    foreach ($Line in ($ManifestText -split "`r?`n" | Where-Object { $_ -match '^[a-f0-9]{64}  ' })) {
      $Parts = $Line -split '  ',2
      $Entry = $Entries[$Parts[1]]
      if (-not $Entry) { throw "Manifest entry missing from ZIP: $($Parts[1])" }
      $Memory = [IO.MemoryStream]::new()
      try {
        $Stream = $Entry.Open(); try { $Stream.CopyTo($Memory) } finally { $Stream.Dispose() }
        $Hasher = [Security.Cryptography.SHA256]::Create()
        try { $Actual = [BitConverter]::ToString($Hasher.ComputeHash($Memory.ToArray())).Replace('-','').ToLowerInvariant() } finally { $Hasher.Dispose() }
      } finally { $Memory.Dispose() }
      if ($Actual -ne $Parts[0]) { throw "Archive SHA256 mismatch: $($Parts[1])" }
    }
    foreach ($Relative in $RequiredRootFiles) { if (-not $Entries.ContainsKey($Relative)) { throw "Required file missing from archive: $Relative" } }
    foreach ($Asset in $AssetManifest) {
      $DistRelative = $Asset.path -replace '^public/',''
      foreach ($Relative in @($Asset.path,"dist/$DistRelative")) { if (-not $Entries.ContainsKey($Relative)) { throw "Required asset missing from archive: $Relative" } }
    }
    $Forbidden = $Zip.Entries | Where-Object {
      $relative = $_.FullName
      $name = [IO.Path]::GetFileName($relative)
      $extension = [IO.Path]::GetExtension($relative)
      ($relative -match '(?i)(^|/)(node_modules|\.git|\.firebase|configstore|CacheStorage|browser-cache|playwright-report|test-results|emulator-data)(/|$)|\.zip$|\.pem$|\.key$|service[-_]?account') -or
      (-not (Test-PackageRelativePath -RelativePath $relative -Extension $extension -Name $name)) -or
      ($relative -match '(?i)^qa/.*(?:Cookies|Login Data|Web Data|Local State|Preferences|History)(?:-journal)?$')
    }
    if ($Forbidden) { throw "Forbidden archive entry: $($Forbidden[0].FullName)" }
  } finally { $Zip.Dispose() }

  # Exercise standard Windows extraction and validate required entries after extraction.
  [IO.Compression.ZipFile]::ExtractToDirectory($TempZip,$Extracted)
  foreach ($Relative in $RequiredRootFiles) { if (-not (Test-Path -LiteralPath (Join-Path $Extracted $Relative) -PathType Leaf)) { throw "Required file missing after extraction: $Relative" } }
  $ExtractedForbidden = Get-ChildItem -LiteralPath $Extracted -File -Recurse -Force | Where-Object {
    $relative = $_.FullName.Substring($Extracted.Length).TrimStart('\').Replace('\','/')
    (-not (Test-PackageRelativePath -RelativePath $relative -Extension $_.Extension -Name $_.Name)) -or
    ($relative -match '(?i)(^|/)(node_modules|\.git|\.firebase|configstore|CacheStorage|browser-cache|playwright-report|test-results|emulator-data)(/|$)|\.zip$|\.pem$|\.key$|service[-_]?account')
  }
  if ($ExtractedForbidden) { throw "Forbidden file survived ZIP extraction: $($ExtractedForbidden[0].FullName)" }
    $ExtractedSensitive = Get-ChildItem -LiteralPath (Join-Path $Extracted 'qa') -File -Recurse -Force -ErrorAction SilentlyContinue | Where-Object {
      $_.Extension -match '(?i)^\.(md|json|csv|txt|mjs|js|ps1|html|log|xml|ya?ml)$' -and -not (Test-PackageTextSafe -Content (Get-Content -LiteralPath $_.FullName -Raw))
    }
    if ($ExtractedSensitive) { throw "Sensitive authentication or credential content survived extraction: $($ExtractedSensitive[0].FullName)" }
  foreach ($Asset in $AssetManifest) {
    $DistRelative = $Asset.path -replace '^public/',''
    foreach ($Relative in @($Asset.path,"dist/$DistRelative")) { if (-not (Test-Path -LiteralPath (Join-Path $Extracted $Relative) -PathType Leaf)) { throw "Required asset missing after extraction: $Relative" } }
  }
  foreach ($Line in ($ManifestText -split "`r?`n" | Where-Object { $_ -match '^[a-f0-9]{64}  ' })) {
    $Parts = $Line -split '  ',2; $Path = Join-Path $Extracted ($Parts[1].Replace('/',[IO.Path]::DirectorySeparatorChar))
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Extracted manifest entry missing: $($Parts[1])" }
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Parts[0]) { throw "Extracted file SHA256 mismatch: $($Parts[1])" }
  }

  if (Test-Path -LiteralPath $Archive) { throw "Refusing to overwrite existing archive: $Archive" }
  Move-Item -LiteralPath $TempZip -Destination $Archive
  $ArchiveHash = (Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash.ToLowerInvariant()
  "$ArchiveHash  $(Split-Path -Leaf $Archive)" | Set-Content -LiteralPath $Sidecar -Encoding ascii
  $FileCount = (Get-ChildItem -LiteralPath $Stage -File -Recurse -Force | Measure-Object).Count
  Write-Output "Archive: $Archive"
  Write-Output "Files: $FileCount (includes PACKAGE-SHA256SUMS.txt)"
  Write-Output "SHA256: $ArchiveHash"
  Write-Output 'ZIP opened, paths normalized, extracted, and every internal SHA256 entry verified.'
} finally {
  foreach ($Path in @($Stage,$Extracted,$TempZip)) {
    if (Test-Path -LiteralPath $Path) {
      $Resolved = [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $Path).Path)
      if (-not $Resolved.StartsWith($TempRoot,[StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing cleanup outside system temp.' }
      Remove-Item -LiteralPath $Resolved -Recurse -Force
    }
  }
}
