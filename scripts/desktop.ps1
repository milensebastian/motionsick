param([ValidateSet('dev','build','test','check')][string]$Action='dev')
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$localCargo=Join-Path $projectRoot '.tools/cargo'
if(Test-Path (Join-Path $localCargo 'bin/cargo.exe')){
 $env:CARGO_HOME=$localCargo
 $env:RUSTUP_HOME=Join-Path $projectRoot '.tools/rustup'
 $env:PATH="$(Join-Path $localCargo 'bin');$env:PATH"
}
if($Action -eq 'test'){cargo test --manifest-path src-tauri/Cargo.toml}
elseif($Action -eq 'check'){cargo check --manifest-path src-tauri/Cargo.toml}
else{npx tauri $Action}
exit $LASTEXITCODE
