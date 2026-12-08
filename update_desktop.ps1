param(
  [string]$RepositoryPath = (Get-Location).Path,
  [switch]$NoPause
)

$ErrorActionPreference = "Stop"
$sourceUrl = "https://raw.githubusercontent.com/codedzero3-lab/usa-directory-extractor/main/index.html"
$temporaryPath = $null
$exitCode = 0

try {
  $repository = (Resolve-Path -LiteralPath $RepositoryPath).Path
  $targetPath = Join-Path $repository "index.html"
  if (-not (Test-Path -LiteralPath $targetPath -PathType Leaf)) {
    throw "No index.html exists in '$repository'. Run this updater from the site repository."
  }

  $temporaryPath = Join-Path $repository ("index.html.download-" + [Guid]::NewGuid().ToString("N"))
  Write-Host "Downloading the latest index.html from the main branch..."
  Invoke-WebRequest -Uri $sourceUrl -OutFile $temporaryPath -UseBasicParsing

  $downloadedHtml = [System.IO.File]::ReadAllText($temporaryPath)
  if ((Get-Item -LiteralPath $temporaryPath).Length -lt 10000 -or
      $downloadedHtml -notmatch "(?is)<html\b" -or
      $downloadedHtml -notmatch "(?is)</html\s*>") {
    throw "The downloaded file did not pass HTML validation. The local index.html was not changed."
  }

  Move-Item -LiteralPath $temporaryPath -Destination $targetPath -Force
  $temporaryPath = $null
  Write-Host "Updated: $targetPath"
  Write-Host "No desktop .exe was rebuilt; this updater updates index.html only."
}
catch {
  Write-Error $_
  $exitCode = 1
}
finally {
  if ($temporaryPath -and (Test-Path -LiteralPath $temporaryPath)) {
    Remove-Item -LiteralPath $temporaryPath -Force
  }
  if (-not $NoPause) {
    Read-Host "Press Enter to close"
  }
}

exit $exitCode
