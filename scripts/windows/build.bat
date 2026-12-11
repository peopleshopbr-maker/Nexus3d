@echo off
:: ==============================================================================
:: Nexus3D Build Script for Windows (Visual Studio 2022 & CMake)
:: ==============================================================================
setlocal enabledelayedexpansion

echo ===================================================
echo Building Nexus3D (Blender 5.3+ Overlay) on Windows
echo ===================================================

set ROOT_DIR=%~dp5..\\..
cd /d %ROOT_DIR%

:: Locate Visual Studio 2022
set VS_WHERE="%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist %VS_WHERE% (
    echo [ERROR] Visual Studio 2022 not found! Please install VS 2022 with C++ workload.
    exit /b 1
)

for /f "usebackq tokens=*" %%i in (`%VS_WHERE% -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do (
    set VS_PATH=%%i
)

if "%VS_PATH%"=="" (
    echo [ERROR] Visual Studio C++ workload not found.
    exit /b 1
)

echo [INFO] Found Visual Studio at: %VS_PATH%
call "%VS_PATH%\VC\Auxiliary\Build\vcvarsall.bat" x64

:: Create build directory
if not exist build mkdir build
cd build

echo [INFO] Configuring CMake with Nexus3D Overrides...
cmake -G "Ninja" ^
    -DCMAKE_BUILD_TYPE=Release ^
    -DWITH_PYTHON=ON ^
    -DWITH_CYCLES=ON ^
    -DNEXUS3D_ENABLE_CUDA=ON ^
    -DNEXUS3D_ENABLE_OPTIX=ON ^
    -DCMAKE_PROJECT_INCLUDE="%ROOT_DIR%/cmake/nexus3d_overrides.cmake" ^
    ..

echo [INFO] Compiling Blender + Nexus3D...
cmake --build . --config Release -j %NUMBER_OF_PROCESSORS%

echo [SUCCESS] Nexus3D build completed successfully!
pause
