[CmdletBinding()]
param(
  [string]$PreferencesPath = ".\job_search\preferences\job_search_preferences.json",

  [string]$JobsPath,

  [string]$ProfilePath = ".\profiles\personal_profile.json",

  [string]$SupplementalProfilePath = ".\application_profile\linkedin_application_profile.json",

  [int]$Top = 15,

  [int]$MinScore = 0,

  [string]$OutputCsv,

  [string]$OutputJson,

  [switch]$PreviewOnly
)

$ErrorActionPreference = "Stop"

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

function ConvertTo-Slug {
  param(
    [string]$Text
  )

  if ([string]::IsNullOrWhiteSpace($Text)) {
    return ""
  }

  $slug = $Text.ToLowerInvariant()
  $slug = [regex]::Replace($slug, "[^a-z0-9]+", "_")
  $slug = $slug.Trim("_")
  $slug = [regex]::Replace($slug, "_{2,}", "_")
  return $slug
}

function Get-OutputPrefix {
  param(
    [Parameter(Mandatory = $true)]
    [pscustomobject]$Preferences
  )

  if (-not [string]::IsNullOrWhiteSpace($Preferences.output_prefix)) {
    return $Preferences.output_prefix
  }

  $keywordsSlug = ConvertTo-Slug $Preferences.keywords
  $locationSlug = ConvertTo-Slug $Preferences.location
  $daysSuffix = if ($Preferences.posted_within_days) { "last$($Preferences.posted_within_days)days" } else { "alltime" }

  $parts = @("linkedin_jobs")
  if ($keywordsSlug) { $parts += $keywordsSlug }
  if ($locationSlug) { $parts += $locationSlug }
  $parts += $daysSuffix

  return ($parts -join "_")
}

$repoRoot = Get-RepoRoot
$preferencesFullPath = Get-AbsolutePath -PathValue $PreferencesPath
if (-not (Test-Path $preferencesFullPath)) {
  throw "Preferences file not found: $preferencesFullPath"
}

$preferences = Get-Content $preferencesFullPath -Raw | ConvertFrom-Json
$outputPrefix = Get-OutputPrefix -Preferences $preferences

if ([string]::IsNullOrWhiteSpace($JobsPath)) {
  $jsonCandidate = Join-Path $repoRoot "job_search\exports\$outputPrefix.json"
  $csvCandidate = Join-Path $repoRoot "job_search\exports\$outputPrefix.csv"
  if (Test-Path $jsonCandidate) {
    $JobsPath = $jsonCandidate
  } elseif (Test-Path $csvCandidate) {
    $JobsPath = $csvCandidate
  } else {
    throw "No job export found for '$outputPrefix'. Run scripts\update_linkedin_jobs_from_preferences.ps1 first, or pass -JobsPath."
  }
}

$jobsFullPath = Get-AbsolutePath -PathValue $JobsPath
$profileFullPath = Get-AbsolutePath -PathValue $ProfilePath
$supplementalProfileFullPath = Get-AbsolutePath -PathValue $SupplementalProfilePath

if (-not (Test-Path $jobsFullPath)) {
  throw "Jobs file not found: $jobsFullPath"
}
if (-not (Test-Path $profileFullPath)) {
  throw "Profile file not found: $profileFullPath"
}

if ([string]::IsNullOrWhiteSpace($OutputJson)) {
  $OutputJson = Join-Path $repoRoot "job_search\shortlists\$($outputPrefix)_shortlist.json"
}
if ([string]::IsNullOrWhiteSpace($OutputCsv)) {
  $OutputCsv = Join-Path $repoRoot "job_search\shortlists\$($outputPrefix)_shortlist.csv"
}

$outputJsonFullPath = Get-AbsolutePath -PathValue $OutputJson
$outputCsvFullPath = Get-AbsolutePath -PathValue $OutputCsv

$summary = [pscustomobject]@{
  PreferencesPath          = $preferencesFullPath
  JobsPath                 = $jobsFullPath
  ProfilePath              = $profileFullPath
  SupplementalProfilePath  = if (Test-Path $supplementalProfileFullPath) { $supplementalProfileFullPath } else { "" }
  OutputJson               = $outputJsonFullPath
  OutputCsv                = $outputCsvFullPath
  Top                      = $Top
  MinScore                 = $MinScore
}

if ($PreviewOnly) {
  $summary
  return
}

$shortlistScript = Join-Path $PSScriptRoot "shortlist_jobs.js"
if (-not (Test-Path $shortlistScript)) {
  throw "Shortlist script not found: $shortlistScript"
}

$nodeArgs = @(
  $shortlistScript,
  "--jobs", $jobsFullPath,
  "--profile", $profileFullPath,
  "--top", ([string]$Top),
  "--min-score", ([string]$MinScore),
  "--output-json", $outputJsonFullPath,
  "--output-csv", $outputCsvFullPath
)

if (Test-Path $supplementalProfileFullPath) {
  $nodeArgs += @("--supplemental-profile", $supplementalProfileFullPath)
}

$summary
& node @nodeArgs
