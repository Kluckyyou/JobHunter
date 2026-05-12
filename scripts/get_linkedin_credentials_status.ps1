[CmdletBinding()]
param(
  [string]$CredentialPath = ".\.secrets\linkedin.credentials.json"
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

$resolvedCredentialPath = Get-AbsolutePath -PathValue $CredentialPath
if (-not (Test-Path $resolvedCredentialPath)) {
  [pscustomobject]@{
    Exists          = $false
    Ready           = $false
    CredentialPath  = $resolvedCredentialPath
    UserName        = $null
    Type            = "json"
  }
  return
}

$credentialJson = Get-Content -Path $resolvedCredentialPath -Raw | ConvertFrom-Json
$userName = if (-not [string]::IsNullOrWhiteSpace($credentialJson.email)) { [string]$credentialJson.email } else { [string]$credentialJson.username }
$hasPassword = -not [string]::IsNullOrWhiteSpace([string]$credentialJson.password)

[pscustomobject]@{
  Exists          = $true
  Ready           = (-not [string]::IsNullOrWhiteSpace($userName)) -and $hasPassword
  CredentialPath  = $resolvedCredentialPath
  UserName        = $userName
  Type            = "json"
}
