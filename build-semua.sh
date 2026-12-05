#!/bin/bash

# Hentikan script seketika jika ada proses build yang gagal/error
set -e

# Tentukan perintah python yang tersedia di sistem (python3 atau python)
if command -v python3 &> /dev/null; then
  PYTHON_CMD="python3"
elif command -v python &> /dev/null; then
  PYTHON_CMD="python"
else
  echo "Error: Python tidak ditemukan di sistem!"
  exit 1
fi

# Simpan lokasi direktori tempat script ini berada
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Daftar folder target
FOLDERS=(
  "public/kdmp-akuntansi-unit-baru-modular"
  "public/kdmp-pos-sembako"
  "public/kdmp-usp"
)

# Nama berkas hasil di public/ (sama dengan .github/workflows/build-semua.yaml),
# urutannya mengikuti FOLDERS.
HASIL=(
  "kdmp-akuntansi-unit-baru.html"
  "kdmp-pos-sembako.html"
  "kdmp-usp.html"
)

for i in "${!FOLDERS[@]}"; do
  FOLDER="${FOLDERS[$i]}"
  echo "=========================================="
  echo "Memproses: $FOLDER"
  echo "=========================================="

  TARGET_DIR="$ROOT_DIR/$FOLDER"

  # Pastikan folder target ada
  if [ ! -d "$TARGET_DIR" ]; then
    echo "Error: Folder $TARGET_DIR tidak ditemukan!"
    exit 1
  fi

  # Masuk ke folder target dan jalankan build.py
  cd "$TARGET_DIR"
  $PYTHON_CMD build.py

  # Salin isi folder dist ke folder tempat script berada
  if [ -d "dist" ]; then
    echo "Menyalin $FOLDER/dist/*.html ke public/${HASIL[$i]}"
    cp -f dist/*.html "$ROOT_DIR/public/${HASIL[$i]}"
  else
    echo "Peringatan: Folder dist/ tidak ditemukan di $FOLDER"
  fi

  # Kembali ke direktori awal
  cd "$ROOT_DIR"
done

echo "=========================================="
echo "Selesai! Semua file berhasil di-build dan disalin."
