function Test-PackageRelativePath {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory=$true)][string]$RelativePath,
    [string]$Extension = [IO.Path]::GetExtension($RelativePath),
    [string]$Name = [IO.Path]::GetFileName($RelativePath)
  )

  $path = $RelativePath.Replace('\','/').TrimStart('/')
  $segments = @($path -split '/')
  $isQa = $path -match '^(?i:qa)/'

  # Never export browser profile state, even when the directory name embeds
  # "profile" inside a longer attempt name (for example cashier-profile-attempt03).
  if ($isQa -and ($segments | Where-Object {
    $_ -match '(?i)profile|^user[-_ ]?data$|^auth[-_ ]?state$|^token[-_ ]?store$|^session(?:[-_ ]?data)?$|^(?:Default|Local Storage|Session Storage|IndexedDB|Service Worker|Cache|CacheStorage|Code Cache|GPUCache|blob_storage|databases)$'
  })) { return $false }
  if ($isQa -and $Name -match '(?i)^(?:Local State|Preferences|Secure Preferences|Cookies(?:-journal)?|Login Data(?:-journal)?|Web Data(?:-journal)?|History(?:-journal)?|Network Action Predictor|Visited Links)$') { return $false }
  if ($isQa -and $Extension -match '(?i)^\.(?:sqlite3?|db|ldb|sst|wal|shm|lock)$') { return $false }
  if ($Name -match '(?i)^ux-vite\.err$') { return $false }
  # Firebase Emulator secret files are local-only, including synthetic values.
  if ($Name -match '(?i)^\.secret\.local$') { return $false }
  if ($Name -match '(?i)^(?:\.tmp-.*|firestore-debug|firebase-debug|emulator-debug).*\.log$') { return $false }

  # QA content is evidence/tooling only. QA media is included only from an
  # explicitly named screenshots/evidence directory; application assets live
  # outside qa/ and are unaffected by this restriction.
  if ($isQa) {
    if ($Extension -match '(?i)^\.(?:png|jpe?g|webp|gif)$') {
      if ($path -notmatch '(?i)^qa/.*/(?:screenshots?|sanitized|evidence)(?:/|[-_.])') { return $false }
    } elseif ($Extension -notmatch '(?i)^\.(?:md|json|csv|txt|mjs|js|ps1|html|log|xml|ya?ml)$') {
      return $false
    }
  }
  return $true
}

function Test-PackageTextSafe {
  [CmdletBinding()]
  param([Parameter(Mandatory=$true)][AllowEmptyString()][string]$Content)
  $sensitivePatterns = @(
    '(?i)-----BEGIN [A-Z ]*PRIVATE KEY-----',
    '(?i)(?:oobCode|refresh_token|access_token|idToken|authToken|Authorization\s*:\s*Bearer)\s*["''=: ]+[^\s"''<>]{12,}',
    '(?i)\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b'
  )
  foreach ($pattern in $sensitivePatterns) { if ($Content -match $pattern) { return $false } }
  return $true
}

Export-ModuleMember -Function Test-PackageRelativePath,Test-PackageTextSafe
