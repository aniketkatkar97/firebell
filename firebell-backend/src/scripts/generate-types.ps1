<#
.SYNOPSIS
    Converts every JSON schema under src/schemas into a TypeScript type file
    under src/types/generated, mirroring the folder structure.

.DESCRIPTION
    Naming follows the schema file name, so generated types never clash with
    hand-written ones:
        src/schemas/users/user.schema.json
            -> src/types/generated/users/user.schema.ts
            -> export interface UserSchema

    Schemas follow the OpenMetadata conventions:
      - Every object schema sets "additionalProperties": false. The script
        fails if any generated type would accept arbitrary properties.
      - Each schema lists its properties explicitly. No allOf inheritance:
        allOf of closed schemas has no valid properties, so quicktype emits
        an empty type.
      - Shared field definitions live in common/basic.schema.json and are
        used with "$ref": "../common/basic.schema.json#/definitions/email".
        Definitions-only schemas generate no file.

    $ref paths are resolved by quicktype relative to each schema file.

    Run from anywhere:
        yarn generate:types
        powershell -ExecutionPolicy Bypass -File src/scripts/generate-types.ps1
#>

$ErrorActionPreference = "Stop"

# Script configuration, relative to the backend root
$SCHEMA_DIRECTORY = "./src/schemas"
$OUTPUT_DIRECTORY = "./src/types/generated"
$MAX_PARALLEL_JOBS = 8

$GenerateTypeScript = {
    param (
        [string]$inputSchema,
        [string]$outputFile,
        [string]$relativeSchemaPath,
        [string]$workingDirectory
    )

    $ErrorActionPreference = "Stop"
    # Background jobs do not inherit the caller's working directory
    Set-Location $workingDirectory

    # PowerShell 5.1 turns native stderr into error records, so relax the
    # preference while quicktype runs and rely on its exit code instead
    $ErrorActionPreference = "Continue"
    $output = & node ./node_modules/quicktype/dist/index.js `
        --src-lang schema --lang typescript --just-types `
        --src "$inputSchema" --out "$outputFile" 2>&1 | ForEach-Object { "$_" }
    $ErrorActionPreference = "Stop"
    if ($LASTEXITCODE -ne 0) {
        throw "quicktype failed for ${relativeSchemaPath}:`n$($output -join "`n")"
    }

    $typescript = [System.IO.File]::ReadAllText($outputFile)
    # Definitions-only schemas (such as common/basic.schema.json) have no root
    # type: quicktype emits nothing or "type X = unknown;". Their definitions
    # are inlined wherever they are referenced, so no file is needed.
    if ($typescript.Trim() -match "^(type \w+ = unknown;)?$") {
        Remove-Item -Path $outputFile -Force
        return "Skipped $relativeSchemaPath (definitions only, no root type)"
    }

    # Like OpenMetadata, every object schema must be closed with
    # "additionalProperties": false. An open object makes quicktype emit
    # "[property: string]: unknown;", which lets any property through.
    # Fail instead of generating loose types.
    $looseTypes = [regex]::Matches($typescript, "(?ms)^export interface (\w+) \{[^}]*?^[ \t]*\[property: string\]: unknown;") |
        ForEach-Object { $_.Groups[1].Value }
    if ($looseTypes) {
        Remove-Item -Path $outputFile -Force
        throw "$relativeSchemaPath has open object type(s): $($looseTypes -join ', '). " +
              "Add `"additionalProperties`": false to each object schema."
    }

    $sourcePath = "src/schemas/" + ($relativeSchemaPath -replace "\\", "/")
    $header = "// Generated from $sourcePath by src/scripts/generate-types.ps1.`n" +
              "// Do not edit by hand: change the schema and run ``yarn generate:types``.`n`n"
    $typescript = $header + ($typescript -replace "\r\n", "`n")
    [System.IO.File]::WriteAllText($outputFile, $typescript, (New-Object System.Text.UTF8Encoding $false))

    return "Generated $($relativeSchemaPath -replace '\.json$', '.ts')"
}

# Run from the backend root, whatever the caller's directory
$ScriptDir = Split-Path -Path $MyInvocation.MyCommand.Definition -Parent
Set-Location (Resolve-Path "$ScriptDir\..\..")

Write-Host "Starting JSON Schema to TypeScript conversion..."

if (-not (Test-Path $SCHEMA_DIRECTORY)) {
    throw "Schema directory not found: $SCHEMA_DIRECTORY"
}
if (-not (Test-Path ./node_modules/quicktype/dist/index.js)) {
    throw "quicktype is not installed. Run 'yarn install' first."
}

# Start from a clean output directory so deleted schemas leave no stale types
if (Test-Path $OUTPUT_DIRECTORY) {
    Remove-Item -Path $OUTPUT_DIRECTORY -Recurse -Force
}
New-Item -ItemType Directory -Path $OUTPUT_DIRECTORY | Out-Null

$schemaRoot = (Resolve-Path $SCHEMA_DIRECTORY).Path.TrimEnd('\')
$outputRoot = (Resolve-Path $OUTPUT_DIRECTORY).Path.TrimEnd('\')
$files = @(Get-ChildItem -Path $schemaRoot -Filter "*.json" -Recurse -File)
Write-Host "Found $($files.Count) schema file(s)."

$jobs = @()
foreach ($file in $files) {
    while (@(Get-Job -State Running).Count -ge $MAX_PARALLEL_JOBS) {
        Start-Sleep -Milliseconds 200
    }

    $relativePath = $file.FullName.Substring($schemaRoot.Length + 1)
    $outputFile = Join-Path $outputRoot ($relativePath -replace "\.json$", ".ts")
    $outputDir = Split-Path $outputFile
    if (-not (Test-Path $outputDir)) {
        New-Item -ItemType Directory -Path $outputDir | Out-Null
    }

    $jobs += Start-Job -Name $relativePath -ScriptBlock $GenerateTypeScript `
        -ArgumentList $file.FullName, $outputFile, $relativePath, $PWD.Path
}

$jobs | Wait-Job | Out-Null

$failed = @()
foreach ($job in $jobs) {
    if ($job.State -eq "Failed") {
        $failed += $job
        Write-Host "FAILED $($job.Name): $($job.ChildJobs[0].JobStateInfo.Reason.Message)" -ForegroundColor Red
    } else {
        Receive-Job $job | ForEach-Object { Write-Host $_ }
    }
}
$jobs | Remove-Job -Force

if ($failed.Count -gt 0) {
    Write-Host "Conversion failed for $($failed.Count) schema file(s)." -ForegroundColor Red
    exit 1
}
Write-Host "Conversion completed successfully!"
