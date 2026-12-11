$ErrorActionPreference = 'Stop'
$arcaPackageRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$arcaArtifactDirectory = Join-Path $arcaPackageRoot 'artifacts'
[System.IO.Directory]::CreateDirectory($arcaArtifactDirectory) | Out-Null
$arcaPackageFiles = @('manifest.json','package.json','package-lock.json','README.md','AGENTS.md','src','docs','demo','scripts','test') | ForEach-Object { Join-Path $arcaPackageRoot $_ }
$arcaVersion = (Get-Content -LiteralPath (Join-Path $arcaPackageRoot 'manifest.json') -Raw | ConvertFrom-Json).version
$arcaZipPath = Join-Path $arcaArtifactDirectory ('Cuenta-clara-' + $arcaVersion + '.zip')
Compress-Archive -LiteralPath $arcaPackageFiles -DestinationPath $arcaZipPath -Force
Get-Item -LiteralPath $arcaZipPath | Select-Object FullName, Length
