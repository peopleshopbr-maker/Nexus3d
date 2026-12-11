#!/usr/bin/env bash
# ==============================================================================
# Nexus3D Build Script for Linux (Ubuntu/Debian/Fedora)
# ==============================================================================
set -e

echo "=================================================="
echo "Building Nexus3D (Blender 5.3+ Overlay) on Linux"
echo "=================================================="

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

# Install system dependencies if apt is available
if command -v apt-get &> /dev/null; then
    echo "[INFO] Checking Debian/Ubuntu dependencies..."
    sudo apt-get update -y
    sudo apt-get install -y build-essential cmake git libxi-dev libglu1-mesa-dev libglew-dev libx11-dev python3-dev ninja-build
fi

# Create build directory
mkdir -p build
cd build

echo "[INFO] Configuring CMake with Nexus3D Overrides..."
cmake -G "Ninja" \
    -DCMAKE_BUILD_TYPE=Release \
    -DWITH_PYTHON=ON \
    -DWITH_CYCLES=ON \
    -DNEXUS3D_ENABLE_CUDA=ON \
    -DNEXUS3D_ENABLE_OPTIX=ON \
    -DCMAKE_PROJECT_INCLUDE="$ROOT_DIR/cmake/nexus3d_overrides.cmake" \
    ..

echo "[INFO] Compiling Blender + Nexus3D (using $(nproc) cores)..."
cmake --build . --config Release -j "$(nproc)"

echo "=================================================="
echo "[SUCCESS] Nexus3D built successfully for Linux!"
echo "Binary located at: build/bin/nexus3d"
echo "=================================================="
