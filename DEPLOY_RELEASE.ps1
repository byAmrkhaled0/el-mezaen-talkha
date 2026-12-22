param([ValidateSet('Build','Backend','Verify')][string]$Mode='Build')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Check-Exit([string]$Step){if($LASTEXITCODE -ne 0){throw "$Step failed (exit $LASTEXITCODE). Stop and inspect the error above."}}
if($Mode -eq 'Build'){
  & node scripts/validate-function-inventory.mjs
  Check-Exit 'Validate local candidate Functions inventory'
} else {
  & node scripts/validate-function-inventory.mjs --require-approved
  Check-Exit 'Require owner-approved exact Functions inventory before cloud access'
}
& node scripts/verify-firestore-indexes.mjs
Check-Exit 'Validate Firestore index definitions'
$project='el-mezaen-talkha'
$manifest=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'FUNCTIONS-DEPLOY-CANDIDATE.json') -Raw | ConvertFrom-Json
$expected=@($manifest.functions | ForEach-Object {$_.name})
$deferred=@($manifest.explicitlyDeferred | ForEach-Object {$_.name})
function Get-Inventory {
  $raw=(& firebase functions:list --project $project --json | Out-String)
  Check-Exit 'Read cloud function inventory'
  $inventory=$raw|ConvertFrom-Json
  if($inventory.status -ne 'success'){throw 'Cloud inventory was not successful.'}
  return @($inventory.result)
}
if($Mode -eq 'Build'){
  & npm ci --include=dev; Check-Exit 'Install frontend dependencies'
  & npm --prefix functions ci; Check-Exit 'Install backend dependencies'
  & npm run build; Check-Exit 'Build'
  & npm run verify:build; Check-Exit 'Verify built assets'
  & npm run audit:links; Check-Exit 'Audit local links'
  Write-Output 'PASS: frontend build ready in dist. No cloud changes.'
  exit 0
}
$remote=@(Get-Inventory)
if($Mode -eq 'Verify'){
  $missing=@($expected|Where-Object {$_ -notin $remote.id})
  $unexpected=@($remote|Where-Object {$_.id -notin $expected -and $_.id -notin $deferred})
  $inactive=@($remote|Where-Object {$_.id -in $expected -and $_.state -ne 'ACTIVE'})
  if($missing.Count){throw ('Missing functions: '+($missing -join ', '))}
  if($unexpected.Count){throw ('Unreviewed deployed functions: '+(($unexpected.id|Sort-Object -Unique) -join ', '))}
  if($inactive.Count){throw ('Inactive functions: '+($inactive.id -join ', '))}
  Write-Output ("PASS: all $($expected.Count) owner-approved candidate functions are deployed and ACTIVE. This checks deployment state, not live business transactions.")
  Write-Output ('Explicitly deferred: '+($deferred -join ', '))
  exit 0
}
# Deployment requires prior owner approval of the exact candidate inventory.
# The local guard above validates names and metadata before any cloud command.
# No deletion, force flag, data import, or global AI secret parameter is used.
$names=@($expected)
if(@($names|Where-Object {$_ -notin $expected}).Count){throw 'Deployment selection contains an unexpected function.'}
$selector=($names|ForEach-Object {'functions:'+$_}) -join ','
Write-Output ('Deploying '+$names.Count+' new or changed functions: '+($names -join ', '))
Write-Output 'Review trigger retry settings and mixed-version compatibility before authorizing any deployment.'
& firebase deploy --project $project --only $selector
Check-Exit 'Backend deployment'
Write-Output 'Backend deploy finished. Run this script again with -Mode Verify.'
