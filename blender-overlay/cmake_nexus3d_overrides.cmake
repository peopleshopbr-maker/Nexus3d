# ==============================================================================
# Nexus3D Overrides for Blender 5.3+ (Mixar Architecture)
# Optimized for NVIDIA CUDA/OptiX and custom branding "Nexus3D"
# ==============================================================================

cmake_minimum_required(VERSION 3.22)

project(Nexus3D_Overrides LANGUAGES C CXX)

message(STATUS "==================================================")
message(STATUS "Loading Nexus3D CMake Overrides for Blender 5.3+")
message(STATUS "==================================================")

# Force Nexus3D Binary Identity & Application Name
set(BLENDER_STUB_NAME "Nexus3D")
set(CPACK_PACKAGE_NAME "Nexus3D")
add_definitions(-D__NEXUS3D_BUILD__)
add_definitions(-DBLENDER_VERSION_MAJOR=5)
add_definitions(-DBLENDER_VERSION_MINOR=3)

# GPU Acceleration flags (NVIDIA CUDA / OptiX)
option(NEXUS3D_ENABLE_CUDA "Enable NVIDIA CUDA acceleration for Cycles & AI" ON)
option(NEXUS3D_ENABLE_OPTIX "Enable NVIDIA OptiX Raytracing engine" ON)

if(NEXUS3D_ENABLE_CUDA)
    message(STATUS "[Nexus3D] NVIDIA CUDA Acceleration enabled.")
    add_definitions(-DWITH_CYCLES_CUDA_BINARIES)
    set(CYCLES_CUDA_architectures "sm_75;sm_80;sm_86;sm_89;sm_90")
endif()

if(NEXUS3D_ENABLE_OPTIX)
    message(STATUS "[Nexus3D] NVIDIA OptiX Raytracing engine enabled.")
    add_definitions(-DWITH_CYCLES_OPTIX)
endif()

# Macro to merge Nexus3D custom Python startup scripts into Blender's source tree
macro(nexus3d_inject_addons SOURCE_DIR TARGET_DIR)
    message(STATUS "[Nexus3D] Injecting Python startup scripts from ${SOURCE_DIR} to ${TARGET_DIR}")
    file(GLOB_RECURSE NEXUS_SCRIPTS "${SOURCE_DIR}/*")
    foreach(SCRIPT ${NEXUS_SCRIPTS})
        file(RELATIVE_PATH REL_PATH ${SOURCE_DIR} ${SCRIPT})
        configure_file(${SCRIPT} ${TARGET_DIR}/${REL_PATH} COPYONLY)
    endforeach()
endmacro()

# Hook into Blender build process to ensure startup scripts are bundled
if(EXISTS "${CMAKE_SOURCE_DIR}/../src/scripts/startup/nexus3d")
    nexus3d_inject_addons(
        "${CMAKE_SOURCE_DIR}/../src/scripts/startup/nexus3d"
        "${CMAKE_BINARY_DIR}/bin/scripts/startup/nexus3d"
    )
endif()
