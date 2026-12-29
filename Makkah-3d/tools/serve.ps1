# Serves this folder on http://localhost and opens a page in Chrome.
# With -Baseline it first places that commit in .baseline, so that the
# benchmark can run the older version unchanged. Needs no installation.
param([string]$Page = 'index.html', [string]$Baseline = '', [int]$Port = 3000, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

if ($Baseline) {
  $old = Join-Path $root '.baseline'
  if (-not (Test-Path (Join-Path $old 'Makkah-3d/index.html'))) {
    Write-Host "Preparing the earlier version $Baseline ..."
    $zip = Join-Path ([IO.Path]::GetTempPath()) "makkah-3d-$Baseline.zip"
    $ready = $false
    try {
      $top = & git -C $root rev-parse --show-toplevel 2>$null
      if ($LASTEXITCODE -eq 0) {
        & git -C $top archive --format=zip -o $zip $Baseline Makkah-3d 2>$null
        $ready = $LASTEXITCODE -eq 0
      }
    } catch { }
    if ($ready) { Expand-Archive -Path $zip -DestinationPath $old -Force }
    else {
      try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing "https://github.com/uishoxa/Makkah-3d/archive/$Baseline.zip" -OutFile $zip
        $work = Join-Path ([IO.Path]::GetTempPath()) "makkah-3d-$Baseline"
        Expand-Archive -Path $zip -DestinationPath $work -Force
        New-Item -ItemType Directory -Force $old | Out-Null
        Copy-Item -Recurse -Force (Join-Path (Get-ChildItem $work -Directory)[0].FullName 'Makkah-3d') $old
      } catch { Write-Warning "The earlier version is not available: $($_.Exception.Message)" }
    }
    if (Test-Path $zip) { Remove-Item $zip }
  }
}

$listener = $null
foreach ($try in $Port..($Port + 20)) {
  $candidate = New-Object Net.HttpListener
  $candidate.Prefixes.Add("http://localhost:$try/")
  try { $candidate.Start(); $listener = $candidate; $Port = $try; break } catch { $candidate.Close() }
}
if (-not $listener) { throw 'No free port was found.' }
$url = "http://localhost:$Port/$Page"
Write-Host "Serving $url"
Write-Host 'Keep this window open. Close it to stop.'
if (-not $NoBrowser) {
  try { Start-Process chrome $url } catch { Start-Process $url }
}

$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json'; '.woff2' = 'font/woff2'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml' }
while ($listener.IsListening) {
  $context = $listener.GetContext()
  $response = $context.Response
  try {
    $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if (-not $path -or $path.EndsWith('/')) { $path += 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $path))
    if ($file.StartsWith($root + [IO.Path]::DirectorySeparatorChar) -and [IO.File]::Exists($file)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
      $response.ContentType = $(if ($type) { $type } else { 'application/octet-stream' })
      $response.Headers.Add('Cache-Control', 'no-cache')
      $response.ContentLength64 = $bytes.Length
      if ($context.Request.HttpMethod -ne 'HEAD') { $response.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else { $response.StatusCode = 404 }
  } catch { Write-Warning $_.Exception.Message }
  finally { try { $response.Close() } catch { } }
}
