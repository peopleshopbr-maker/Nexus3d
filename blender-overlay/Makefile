# Nexus3D Makefile for Blender 5.3+ Overlay (Mixar Architecture)

.PHONY: all build-linux build-windows test clean setup

all:
	@echo "Nexus3D Build System"
	@echo "  make setup        - Install build dependencies"
	@echo "  make build-linux  - Build Blender + Nexus3D on Linux"
	@echo "  make build-windows- Build Blender + Nexus3D on Windows (via WSL/Cross or MinGW)"
	@echo "  make test         - Run unit tests with pytest and bpy stubs"
	@echo "  make clean        - Clean build artifacts"

setup:
	@echo "Setting up Nexus3D development workspace..."
	python -m pip install --upgrade pip pytest requests pydantic

build-linux:
	@echo "Executing Linux build script..."
	chmod +x scripts/unix/build.sh
	./scripts/unix/build.sh

build-windows:
	@echo "Executing Windows build script..."
	cmd.exe /c "scripts\\windows\\build.bat"

test:
	@echo "Running Nexus3D unit tests..."
	PYTHONPATH=src pytest tests/test_nexus_core.py -v

clean:
	@echo "Cleaning build directories..."
	rm -rf build/ source/ cmake-build-*
