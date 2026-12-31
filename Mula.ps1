$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Pasang Node.js 24 sebelum membuka aplikasi."
}
if ([int](node -p "process.versions.node.split('.')[0]") -lt 24) { throw "Gunakan Node.js 24 atau lebih baharu." }
if (-not $env:DB) { $env:DB = Join-Path $HOME "KetickXGuard.sqlite" }
if (!(Test-Path $env:DB) -or (Read-Host "Tambah syarikat? y untuk ya, Enter untuk teruskan") -eq 'y') {
  $company = Read-Host "Nama syarikat"
  if (!$company.Trim() -or $company.StartsWith('#')) { throw "Nama syarikat tidak sah" }
  $username = Read-Host "Nama pengguna pemilik"
  $secret = Read-Host "Kata laluan sekurang-kurangnya 12 aksara" -AsSecureString
  try {
    $env:KX_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
    node server.mjs add $company $username
    if ($LASTEXITCODE -ne 0) { throw "Pendaftaran gagal" }
  } finally { Remove-Item Env:KX_PASSWORD -ErrorAction SilentlyContinue }
}
Write-Host "Buka http://127.0.0.1:8080 dalam browser. Tekan Ctrl+C untuk berhenti."
node server.mjs
