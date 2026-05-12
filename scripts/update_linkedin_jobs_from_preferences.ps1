[CmdletBinding()]
param(
  [string]$PreferencesPath = ".\\job_search\\preferences\\job_search_preferences.json",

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

function Get-PostedWithinFilterValue {
  param(
    [int]$Days
  )

  $secondsByDayCount = @{
    1  = 86400
    3  = 259200
    7  = 604800
    30 = 2592000
  }

  if (-not $secondsByDayCount.ContainsKey($Days)) {
    throw "Unsupported posted_within_days value '$Days'. Supported values: 1, 3, 7, 30."
  }

  return "r$($secondsByDayCount[$Days])"
}

function Get-ExperienceLevelFilterValue {
  param(
    [Parameter(Mandatory = $true)]
    [object[]]$Levels
  )

  $codeByLevel = @{
    "internship"        = "1"
    "entry_level"       = "2"
    "entry level"       = "2"
    "entry-level"       = "2"
    "associate"         = "3"
    "mid_senior"        = "4"
    "mid senior"        = "4"
    "mid-senior"        = "4"
    "mid_senior_level"  = "4"
    "mid-senior level"  = "4"
    "mid-senior-level"  = "4"
    "director"          = "5"
    "executive"         = "6"
  }

  $codes = [System.Collections.Generic.List[string]]::new()
  foreach ($level in $Levels) {
    if ($null -eq $level) {
      continue
    }

    $normalized = ([string]$level).Trim().ToLowerInvariant()
    if ([string]::IsNullOrWhiteSpace($normalized)) {
      continue
    }

    if (-not $codeByLevel.ContainsKey($normalized)) {
      throw "Unsupported experience level '$level'. Supported values include internship, entry_level, associate, mid_senior, director, executive."
    }

    $code = $codeByLevel[$normalized]
    if (-not $codes.Contains($code)) {
      $codes.Add($code)
    }
  }

  return ($codes -join ",")
}

function New-LinkedInJobsSearchUrl {
  param(
    [Parameter(Mandatory = $true)]
    [pscustomobject]$Preferences
  )

  if (-not [string]::IsNullOrWhiteSpace($Preferences.search_url_override)) {
    return $Preferences.search_url_override
  }

  $queryPairs = [System.Collections.Generic.List[string]]::new()

  if ([string]::IsNullOrWhiteSpace($Preferences.keywords)) {
    throw "Preferences must include 'keywords' unless 'search_url_override' is set."
  }

  $queryPairs.Add("keywords=$([System.Uri]::EscapeDataString($Preferences.keywords))")

  if (-not [string]::IsNullOrWhiteSpace($Preferences.location)) {
    $queryPairs.Add("location=$([System.Uri]::EscapeDataString($Preferences.location))")
  }

  if ($null -ne $Preferences.posted_within_days) {
    $queryPairs.Add("f_TPR=$([System.Uri]::EscapeDataString((Get-PostedWithinFilterValue -Days ([int]$Preferences.posted_within_days))))")
  }

  if ($null -ne $Preferences.experience_levels) {
    $experienceLevels = @($Preferences.experience_levels) | Where-Object { $null -ne $_ -and -not [string]::IsNullOrWhiteSpace([string]$_) }
    if ($experienceLevels.Count -gt 0) {
      $queryPairs.Add("f_E=$([System.Uri]::EscapeDataString((Get-ExperienceLevelFilterValue -Levels $experienceLevels)))")
    }
  }

  if ($Preferences.easy_apply_only -eq $true) {
    $queryPairs.Add("f_AL=true")
  }

  if ($Preferences.sort_by -eq "date") {
    $queryPairs.Add("sortBy=DD")
  }

  if ($Preferences.raw_query_params) {
    $rawParams = $Preferences.raw_query_params.PSObject.Properties
    foreach ($property in $rawParams) {
      if ([string]::IsNullOrWhiteSpace($property.Name)) {
        continue
      }
      if ($null -eq $property.Value -or [string]::IsNullOrWhiteSpace([string]$property.Value)) {
        continue
      }
      $queryPairs.Add(
        "{0}={1}" -f
          [System.Uri]::EscapeDataString($property.Name),
          [System.Uri]::EscapeDataString([string]$property.Value)
      )
    }
  }

  $queryPairs.Add("position=1")
  $queryPairs.Add("pageNum=0")

  return "https://www.linkedin.com/jobs/search/?$($queryPairs -join '&')"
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

$preferencesFullPath = Get-AbsolutePath -PathValue $PreferencesPath
if (-not (Test-Path $preferencesFullPath)) {
  throw "Preferences file not found: $preferencesFullPath"
}

$preferences = Get-Content $preferencesFullPath -Raw | ConvertFrom-Json
$preferencesUpdated = $false

if (-not ($preferences.PSObject.Properties.Name -contains "max_pages") -or $null -eq $preferences.max_pages -or [string]::IsNullOrWhiteSpace([string]$preferences.max_pages)) {
  Add-Member -InputObject $preferences -NotePropertyName "max_pages" -NotePropertyValue 40 -Force
  $preferencesUpdated = $true
}

if (-not ($preferences.PSObject.Properties.Name -contains "experience_levels") -or $null -eq $preferences.experience_levels) {
  Add-Member -InputObject $preferences -NotePropertyName "experience_levels" -NotePropertyValue @() -Force
  $preferencesUpdated = $true
}

if ($preferencesUpdated) {
  $preferences | ConvertTo-Json -Depth 10 | Set-Content -Path $preferencesFullPath -Encoding utf8
}

$searchUrl = New-LinkedInJobsSearchUrl -Preferences $preferences
$repoRoot = Get-RepoRoot
$outputPrefix = Get-OutputPrefix -Preferences $preferences
$jobSearchRoot = Join-Path $repoRoot "job_search"
$jobSearchExportsRoot = Join-Path $jobSearchRoot "exports"
$outputCsv = Join-Path $jobSearchExportsRoot ($outputPrefix + ".csv")
$outputJson = Join-Path $jobSearchExportsRoot ($outputPrefix + ".json")
$maxPages = if ($preferences.max_pages) { [int]$preferences.max_pages } else { 40 }
$sessionName = if ([string]::IsNullOrWhiteSpace($preferences.session_name)) { "linkedin" } else { [string]$preferences.session_name }

$summary = [pscustomobject]@{
  PreferencesPath = $preferencesFullPath
  SearchUrl       = $searchUrl
  OutputCsv       = $outputCsv
  OutputJson      = $outputJson
  SessionName     = $sessionName
  MaxPages        = $maxPages
}

if ($PreviewOnly) {
  $summary
  return
}

$exportScriptPath = Join-Path $PSScriptRoot "export_linkedin_jobs.ps1"
if (-not (Test-Path $exportScriptPath)) {
  throw "Export script not found: $exportScriptPath"
}

$summary

& $exportScriptPath `
  -Url $searchUrl `
  -OutputCsv $outputCsv `
  -OutputJson $outputJson `
  -SessionName $sessionName `
  -MaxPages $maxPages
