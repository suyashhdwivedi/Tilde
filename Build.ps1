param([switch]$WebOnly)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw 'Install Node.js 20 or newer and reopen PowerShell.'
    }
    & node .\src\build.cjs
    if ($LASTEXITCODE -ne 0) { throw 'HTML build failed.' }
    if (-not $WebOnly) {
        $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        if (-not (Test-Path -LiteralPath $compiler)) {
            throw 'The 64-bit .NET Framework C# compiler is missing. Use -WebOnly for the HTML build.'
        }
        & .\src\desktop\build.ps1
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src\desktop\Tilde.exe') -Destination (Join-Path $PSScriptRoot 'outputs\Tilde.exe') -Force
    }
    Write-Output "Built files are in $PSScriptRoot\outputs"
} finally {
    Pop-Location
}
