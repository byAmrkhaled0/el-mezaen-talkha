$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Archive = Join-Path $Root 'ELMEZAEN-FINAL-DELIVERY-CANDIDATE.zip'
$Sidecar = "$Archive.sha256"
if (Test-Path -LiteralPath $Archive) { throw "Refusing to overwrite existing archive: $Archive" }
$TempRoot = [IO.Path]::GetFullPath($Root)
$Stage = Join-Path $TempRoot (".delivery-candidate-stage-" + [guid]::NewGuid().ToString('N'))
$Stage = [IO.Path]::GetFullPath($Stage)
if (-not $Stage.StartsWith($TempRoot,[StringComparison]::OrdinalIgnoreCase)) { throw 'Temporary stage escaped the system temp directory.' }
New-Item -ItemType Directory -Path $Stage | Out-Null

function Copy-Tree([string]$Relative) {
  $Source = Join-Path $Root $Relative
  if (-not (Test-Path -LiteralPath $Source)) { return }
  foreach ($File in (Get-ChildItem -LiteralPath $Source -File -Recurse -Force)) {
    $Full = $File.FullName
    $Rel = [Uri]::UnescapeDataString(([Uri]($Root.TrimEnd('\')+'\')).MakeRelativeUri([Uri]$Full).ToString()).Replace('/',[IO.Path]::DirectorySeparatorChar)
    $Parts = $Rel -split '[\\/]'
    $MatchRel = $Rel.Replace('\','/')
    if ($Parts | Where-Object { $_ -in @('node_modules','.git','.firebase','.cache','.local','.vite','coverage','browser-cache','playwright-report','test-results','__pycache__','tmp','temp','firebase-cli-config-phase1','isolated-appdata-phase1') }) { continue }
    if ($File.Name -match '^\.env($|\.)|\.log$|\.tmp$|\.pyc$|\.zip$|\.tar(\.gz)?$|\.pem$|\.key$|service[-_]?account|credentials|browser[-_]?profile|session[-_]?cookie' ) { continue }
    if ($MatchRel -like 'design-reference/*' -or ($MatchRel -like 'qa/*' -and $File.Extension -match '^\.(png|jpe?g|webp|gif)$') -or $MatchRel -like 'release-evidence/*') { continue }
    if ($MatchRel -like 'qa/release-closure/emulator-results/*.log') { continue }
    if ($MatchRel -match '^qa/release-closure/phase1-.*\.(txt|log)$') { continue }
    if ($File.Extension -eq '.json') {
      try { $Json = Get-Content -LiteralPath $Full -Raw | ConvertFrom-Json; if ($Json.type -eq 'service_account' -or $Json.private_key) { continue } } catch {}
    }
    $Destination = Join-Path $Stage ($Rel -replace '\\','/')
    $Parent = Split-Path -Parent $Destination
    New-Item -ItemType Directory -Path $Parent -Force | Out-Null
    Copy-Item -LiteralPath $Full -Destination $Destination
  }
}

function Copy-File([string]$Relative) {
  $Source = Join-Path $Root $Relative
  if (-not (Test-Path -LiteralPath $Source -PathType Leaf)) { return }
  $Destination = Join-Path $Stage $Relative
  New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
  Copy-Item -LiteralPath $Source -Destination $Destination
}

try {
  $Directories = @('about','account','admin','booking','branches','celebrities','dist','docs','functions','gallery','hair-systems','login','news','packages','public','results','reviews','services','src','team','worker','tests','scripts','qa-only','qa-tools')
  foreach ($Directory in $Directories) { Copy-Tree $Directory }
  Copy-Tree 'qa\release-closure'
  Copy-Tree 'qa\local-review\unified-workspaces-4205'
  Copy-File 'qa\local-review\final-delivery-20261208\final-verification-summary.json'
  foreach ($Shot in @('ux-admin-1440.png','ux-admin-390.png','ux-cashier-1440.png','ux-cashier-390.png')) {
    Copy-File "qa\local-review\final-delivery-20261208\$Shot"
  }
  # Keep root-level QA runners and the existing measurement tool while the
  # general QA tree remains filtered for screenshots, raw logs, and runtime data.
  foreach ($Tool in (Get-ChildItem -LiteralPath (Join-Path $Root 'qa') -File -Filter '*.mjs')) {
    Copy-File ("qa\" + $Tool.Name)
  }
  Copy-File 'qa\local-review\measure-performance-4205.ps1'
  # This is a sanitized configuration template, not a secret-bearing .env file.
  Copy-File 'functions\.env.example'
  Copy-File 'index.html'
  # Required by the included Vite UX-preview config; fixtures are synthetic.
  Copy-File 'review-fixtures.js'
  $SummarySource = Join-Path $Root 'qa\release-closure\emulator-results'
  if (Test-Path -LiteralPath $SummarySource) {
    $SummaryDestination = Join-Path $Stage 'qa\release-closure\emulator-results'
    New-Item -ItemType Directory -Path $SummaryDestination -Force | Out-Null
    Get-ChildItem -LiteralPath $SummarySource -File -Filter '*-summary.json' | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $SummaryDestination }
  }
  $RootFiles = @(
    '.firebaserc.example','.gitignore','404.html','DEPLOY_RELEASE.ps1','RUN_LOCAL_REVIEW.ps1',
    'firebase.json','firebase.local-review.json','firebase.qa.json','firebase.operations.qa.json','firebase.operations-gate.qa.json','firebase.delivery-gates.qa.json','firebase.final-ai.qa.json','firebase.target-lock.qa.json','firebase.targets.qa.json',
    'firestore.indexes.json','firestore.rules','storage.rules','vercel.json','vite.config.js','vite.local.config.mjs','vite.ux-preview.config.mjs',
    'package.json','package-lock.json','README_AR.md','QA-HANDOVER.md','QA-ACCEPTANCE-CHECKLIST.md','RELEASE-STATUS.md',
    'MASTER-BACKLOG.md','ENGINEERING-FIX-REPORT.md','FINAL-QA-REPORT.md','PERFORMANCE-COMPARISON.md','PRODUCTION-READINESS.md','DEPLOYMENT-PLAN.md','QA-ENVIRONMENT-RECOVERY.md',
    'HANDOFF.md','QA-ACCEPTANCE-MATRIX-PHASE4.md','PHASE-3-REPORT.md','PHASE-4-REPORT.md','PHASE-2-REPORT.md','PHASE-2-CLOSURE-REPORT.md','FINAL-DELIVERY-SPRINT-REPORT.md','FUNCTIONS-DEPLOY-CANDIDATE.json'
  )
  foreach ($Name in $RootFiles) {
    $Source = Join-Path $Root $Name
    if (Test-Path -LiteralPath $Source -PathType Leaf) { Copy-Item -LiteralPath $Source -Destination (Join-Path $Stage $Name) }
  }

  $HashLines = [System.Collections.Generic.List[string]]::new()
  Get-ChildItem -LiteralPath $Stage -File -Recurse -Force | Sort-Object FullName | ForEach-Object {
    $Rel = [Uri]::UnescapeDataString(([Uri]($Stage.TrimEnd('\')+'\')).MakeRelativeUri([Uri]$_.FullName).ToString())
    $Hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $HashLines.Add("$Hash  $Rel")
  }
  $HashLines | Set-Content -LiteralPath (Join-Path $Stage 'PACKAGE-SHA256SUMS.txt') -Encoding utf8

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory($Stage,$Archive,[IO.Compression.CompressionLevel]::Optimal,$false)
  $Zip = [IO.Compression.ZipFile]::OpenRead($Archive)
  try {
    $ManifestEntry = $Zip.GetEntry('PACKAGE-SHA256SUMS.txt')
    if (-not $ManifestEntry) { throw 'Archive integrity manifest is missing.' }
    $Reader = [IO.StreamReader]::new($ManifestEntry.Open())
    try { $Manifest = $Reader.ReadToEnd() } finally { $Reader.Dispose() }
    foreach ($Line in ($Manifest -split "`r?`n" | Where-Object { $_ -match '^[a-f0-9]{64}  ' })) {
      $Parts = $Line -split '  ',2; $Entry = $Zip.GetEntry($Parts[1].Replace('/','\'))
      if (-not $Entry) { throw "Manifest file missing from ZIP: $($Parts[1])" }
      $Memory = [IO.MemoryStream]::new()
      try { $Stream=$Entry.Open(); try { $Stream.CopyTo($Memory) } finally { $Stream.Dispose() }; $Bytes=$Memory.ToArray() } finally { $Memory.Dispose() }
      $Hasher=[Security.Cryptography.SHA256]::Create();try{$Actual=[BitConverter]::ToString($Hasher.ComputeHash($Bytes)).Replace('-','').ToLowerInvariant()}finally{$Hasher.Dispose()}
      if ($Actual -ne $Parts[0]) { throw "Archive SHA mismatch: $($Parts[1])" }
    }
  } finally { $Zip.Dispose() }
  $ArchiveHash = (Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash.ToLowerInvariant()
  "$ArchiveHash  $(Split-Path -Leaf $Archive)" | Set-Content -LiteralPath $Sidecar -Encoding ascii
  $FileCount = (Get-ChildItem -LiteralPath $Stage -File -Recurse -Force | Measure-Object).Count
  Write-Output "Archive: $Archive"
  Write-Output "Files: $FileCount (includes PACKAGE-SHA256SUMS.txt)"
  Write-Output "SHA256: $ArchiveHash"
  Write-Output 'ZIP integrity and every manifest-listed entry verified.'
  Write-Output 'Personal design-reference screenshots, raw emulator logs, node_modules, runtime caches, credentials and nested archives were excluded.'
} finally {
  if (Test-Path -LiteralPath $Stage) {
    $ResolvedStage = [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $Stage).Path)
    if (-not $ResolvedStage.StartsWith($TempRoot.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to remove stage outside workspace.' }
    Remove-Item -LiteralPath $ResolvedStage -Recurse -Force
  }
}
