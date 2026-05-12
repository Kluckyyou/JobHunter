[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Url,

  [string]$OutputCsv = ".\job_search\exports\linkedin_jobs_export.csv",

  [string]$OutputJson,

  [string]$SessionName = "linkedin",

  [int]$MaxPages = 40,

  [int]$InitialWaitMs = 5000,

  [int]$PageSettleWaitMs = 2000,

  [int]$PageAdvanceProbeWaitMs = 1200,

  [int]$PageAdvanceProbeCount = 12,

  [string]$LinkedInCredentialPath = ".\.secrets\linkedin.credentials.json",

  [switch]$SkipLoginCheck,

  [switch]$SkipDescriptions
)

$ErrorActionPreference = "Stop"

if (-not $OutputJson) {
  $csvBaseName = [System.IO.Path]::GetFileNameWithoutExtension($OutputCsv)
  $csvDirectory = Split-Path -Parent $OutputCsv
  if ([string]::IsNullOrWhiteSpace($csvDirectory)) {
    $csvDirectory = "."
  }
  $OutputJson = Join-Path $csvDirectory ($csvBaseName + ".json")
}

$playwrightCli = Join-Path $env:APPDATA "npm\playwright-cli.cmd"
if (-not (Test-Path $playwrightCli)) {
  throw "playwright-cli.cmd not found at $playwrightCli"
}

$scriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$scrapeTemplate = Join-Path $scriptDirectory "linkedin_scrape_jobs.js"
if (-not (Test-Path $scrapeTemplate)) {
  throw "Scrape script not found: $scrapeTemplate"
}

$loginTemplate = Join-Path $scriptDirectory "linkedin_login_if_needed.js"
if (-not (Test-Path $loginTemplate)) {
  throw "Login helper script not found: $loginTemplate"
}

function Invoke-PlaywrightCli {
  param(
    [Parameter(Mandatory = $true)]
    [string[]]$Arguments
  )

  & $playwrightCli @Arguments
}

function Ensure-LinkedInSessionOpen {
  $listOutput = Invoke-PlaywrightCli @("list") | Out-String
  if ($listOutput -match "(?ms)-\s+$([regex]::Escape($SessionName)):\s+.*?status:\s+open") {
    return
  }

  Write-Host "Opening headed persistent Playwright session '$SessionName'..."
  Invoke-PlaywrightCli @("-s=$SessionName", "open", "--headed", "--persistent") | Out-Null
  Start-Sleep -Seconds 4
}

Ensure-LinkedInSessionOpen

function Get-RepoRoot {
  return Split-Path -Parent $PSScriptRoot
}

function Get-AbsolutePath {
  param(
    [Parameter(Mandatory = $true)]
    [string]$PathValue
  )

  if ([System.IO.Path]::IsPathRooted($PathValue)) {
    return $PathValue
  }

  return Join-Path (Get-RepoRoot) $PathValue
}

function Test-HasValue {
  param(
    [object]$Value
  )

  if ($null -eq $Value) {
    return $false
  }
  return -not [string]::IsNullOrWhiteSpace([string]$Value)
}

function Set-ObjectProperty {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Object,

    [Parameter(Mandatory = $true)]
    [string]$Name,

    [object]$Value
  )

  if ($Object.PSObject.Properties.Name -contains $Name) {
    $Object.$Name = $Value
  } else {
    Add-Member -InputObject $Object -NotePropertyName $Name -NotePropertyValue $Value
  }
}

function Get-JobKey {
  param(
    [object]$Job
  )

  if (Test-HasValue $Job.jobId) {
    return [string]$Job.jobId
  }

  $parts = @($Job.title, $Job.company, $Job.location) | ForEach-Object {
    if ($null -eq $_) { "" } else { [string]$_ }
  }
  return ($parts -join "__").ToLowerInvariant()
}

function Merge-CurrentJobsWithExistingFields {
  param(
    [Parameter(Mandatory = $true)]
    [object]$CurrentData,

    [object]$ExistingData
  )

  $existingByKey = @{}
  if ($ExistingData -and $ExistingData.jobs) {
    foreach ($existingJob in @($ExistingData.jobs)) {
      $key = Get-JobKey -Job $existingJob
      if (-not [string]::IsNullOrWhiteSpace($key) -and -not $existingByKey.ContainsKey($key)) {
        $existingByKey[$key] = $existingJob
      }
    }
  }

  $seen = @{}
  $mergedJobs = [System.Collections.Generic.List[object]]::new()
  foreach ($job in @($CurrentData.jobs)) {
    $key = Get-JobKey -Job $job
    if ([string]::IsNullOrWhiteSpace($key) -or $seen.ContainsKey($key)) {
      continue
    }
    $seen[$key] = $true

    $existingJob = $existingByKey[$key]
    if ($existingJob) {
      if (-not (Test-HasValue $job.description) -and (Test-HasValue $existingJob.description)) {
        Set-ObjectProperty -Object $job -Name "description" -Value $existingJob.description
        Set-ObjectProperty -Object $job -Name "descriptionSource" -Value $existingJob.descriptionSource
        Set-ObjectProperty -Object $job -Name "descriptionError" -Value $existingJob.descriptionError
      }

      $firstSeenAt = if (Test-HasValue $existingJob.firstSeenAt) {
        $existingJob.firstSeenAt
      } elseif (Test-HasValue $ExistingData.scrapedAt) {
        $ExistingData.scrapedAt
      } else {
        $CurrentData.scrapedAt
      }
      Set-ObjectProperty -Object $job -Name "firstSeenAt" -Value $firstSeenAt
    } else {
      Set-ObjectProperty -Object $job -Name "firstSeenAt" -Value $CurrentData.scrapedAt
    }

    Set-ObjectProperty -Object $job -Name "lastSeenAt" -Value $CurrentData.scrapedAt
    $mergedJobs.Add($job)
  }

  Set-ObjectProperty -Object $CurrentData -Name "jobs" -Value @($mergedJobs)
  Set-ObjectProperty -Object $CurrentData -Name "totalJobs" -Value $mergedJobs.Count
  Set-ObjectProperty -Object $CurrentData -Name "updateRule" -Value "current-search-results-deduped-by-jobId-preserving-firstSeenAt-and-existing-description"
  return $CurrentData
}

function Invoke-LinkedInLoginIfNeeded {
  if ($SkipLoginCheck) {
    return
  }

  $resolvedCredentialPath = Get-AbsolutePath -PathValue $LinkedInCredentialPath
  if (-not (Test-Path $resolvedCredentialPath)) {
    Write-Warning "LinkedIn credentials not found. Fill .secrets\linkedin.credentials.json with your LinkedIn email and password."
    return
  }

  $credentialJson = Get-Content -Path $resolvedCredentialPath -Raw | ConvertFrom-Json
  $linkedinUserName = if (-not [string]::IsNullOrWhiteSpace($credentialJson.email)) { [string]$credentialJson.email } else { [string]$credentialJson.username }
  $linkedinPassword = [string]$credentialJson.password

  if ([string]::IsNullOrWhiteSpace($linkedinUserName) -or [string]::IsNullOrWhiteSpace($linkedinPassword)) {
    Write-Warning "LinkedIn credential file exists but is missing email/username or password: $resolvedCredentialPath"
    return
  }

  $tempDirectory = Join-Path (Get-RepoRoot) ".codex-temp"
  if (-not (Test-Path $tempDirectory)) {
    New-Item -ItemType Directory -Path $tempDirectory | Out-Null
  }

  $renderedLoginScript = Join-Path $tempDirectory "linkedin_login_if_needed.rendered.js"
  $loginContent = Get-Content $loginTemplate -Raw
  $renderedLoginContent = $loginContent `
    -replace "__LINKEDIN_EMAIL__", (ConvertTo-Json $linkedinUserName -Compress) `
    -replace "__LINKEDIN_PASSWORD__", (ConvertTo-Json $linkedinPassword -Compress) `
    -replace "__LINKEDIN_TARGET_URL__", (ConvertTo-Json $Url -Compress)

  Set-Content -Path $renderedLoginScript -Value $renderedLoginContent -Encoding utf8

  try {
    Write-Host "Checking LinkedIn login state..."
    $loginJson = Invoke-PlaywrightCli @("-s=$SessionName", "run-code", "--filename=$renderedLoginScript", "--raw")
    $loginJsonText = ($loginJson | Out-String).Trim()
    if ($loginJsonText.StartsWith('"')) {
      $loginJsonText = $loginJsonText | ConvertFrom-Json
    }
    $loginState = $loginJsonText | ConvertFrom-Json

    if ($loginState.status -in @("already_logged_in", "logged_in")) {
      Write-Host "LinkedIn login state: $($loginState.status)"
      return
    }

    if ($loginState.status -eq "missing_credentials") {
      Write-Warning "LinkedIn credentials were not passed to login helper."
      return
    }

    throw "LinkedIn login blocked or failed: $($loginState.reason)"
  }
  finally {
    Remove-Item $renderedLoginScript -ErrorAction SilentlyContinue
  }
}

Invoke-LinkedInLoginIfNeeded

$resolvedCsv = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputCsv)
$resolvedJson = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputJson)

$csvDirectoryResolved = Split-Path -Parent $resolvedCsv
$jsonDirectoryResolved = Split-Path -Parent $resolvedJson
if (-not (Test-Path $csvDirectoryResolved)) {
  New-Item -ItemType Directory -Path $csvDirectoryResolved | Out-Null
}
if (-not (Test-Path $jsonDirectoryResolved)) {
  New-Item -ItemType Directory -Path $jsonDirectoryResolved | Out-Null
}

$renderedScript = Join-Path $scriptDirectory "linkedin_scrape_jobs.rendered.js"
$templateContent = Get-Content $scrapeTemplate -Raw
$urlJsLiteral = ConvertTo-Json $Url -Compress
$fetchDescriptionsLiteral = if ($SkipDescriptions) { "false" } else { "true" }
$renderedContent = $templateContent `
  -replace "__LINKEDIN_JOBS_URL__", $urlJsLiteral `
  -replace "__LINKEDIN_MAX_PAGES__", [string]$MaxPages `
  -replace "__LINKEDIN_INITIAL_WAIT_MS__", [string]$InitialWaitMs `
  -replace "__LINKEDIN_PAGE_SETTLE_WAIT_MS__", [string]$PageSettleWaitMs `
  -replace "__LINKEDIN_PAGE_ADVANCE_PROBE_WAIT_MS__", [string]$PageAdvanceProbeWaitMs `
  -replace "__LINKEDIN_PAGE_ADVANCE_PROBE_COUNT__", [string]$PageAdvanceProbeCount `
  -replace "__LINKEDIN_FETCH_DESCRIPTIONS__", $fetchDescriptionsLiteral
Set-Content -Path $renderedScript -Value $renderedContent -Encoding utf8

try {
  Write-Host "Scraping LinkedIn jobs..."
  $json = Invoke-PlaywrightCli @("-s=$SessionName", "run-code", "--filename=$renderedScript", "--raw")
  if ([string]::IsNullOrWhiteSpace(($json | Out-String))) {
    throw "Scraper returned empty output."
  }

  $jsonText = ($json | Out-String).Trim()
  if (-not $jsonText.StartsWith("{")) {
    throw "Scraper did not return JSON.`n$jsonText"
  }

  $existingData = $null
  if (Test-Path $resolvedJson) {
    try {
      $existingData = Get-Content $resolvedJson -Raw | ConvertFrom-Json
    } catch {
      Write-Warning "Existing JSON could not be parsed and will not be merged: $resolvedJson"
    }
  }

  $data = $jsonText | ConvertFrom-Json

  if (-not $data.jobs -or $data.jobs.Count -eq 0) {
    $message = "No jobs were extracted."
    if ($data.currentUrl) {
      $message += " Current URL: $($data.currentUrl)"
    }
    if ($data.title) {
      $message += " Page title: $($data.title)"
    }
    throw $message
  }

  $data = Merge-CurrentJobsWithExistingFields -CurrentData $data -ExistingData $existingData
  $data | ConvertTo-Json -Depth 20 | Set-Content -Path $resolvedJson -Encoding utf8
  $data.jobs | Export-Csv -Path $resolvedCsv -NoTypeInformation -Encoding utf8

  [pscustomobject]@{
    TotalJobs  = $data.totalJobs
    PageCount  = $data.pages.Count
    CsvPath    = $resolvedCsv
    JsonPath   = $resolvedJson
    CurrentUrl = $data.currentUrl
    Title      = $data.title
  }
}
finally {
  Remove-Item $renderedScript -ErrorAction SilentlyContinue
}
