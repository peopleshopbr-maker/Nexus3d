# ==============================================================================
# Nexus3D Unit Tests (pytest with bpy mocks/stubs)
# ==============================================================================

import sys
import unittest
from unittest.mock import MagicMock

# Create mock for bpy when running outside Blender
if 'bpy' not in sys.modules:
    mock_bpy = MagicMock()
    mock_bpy.types.PropertyGroup = object
    mock_bpy.types.Operator = object
    mock_bpy.types.Panel = object
    mock_bpy.props.StringProperty = lambda *a, **kw: None
    mock_bpy.props.EnumProperty = lambda *a, **kw: None
    mock_bpy.props.FloatProperty = lambda *a, **kw: None
    mock_bpy.props.BoolProperty = lambda *a, **kw: None
    mock_bpy.props.IntProperty = lambda *a, **kw: None
    mock_bpy.props.PointerProperty = lambda *a, **kw: None
    mock_bpy.props.CollectionProperty = lambda *a, **kw: None
    sys.modules['bpy'] = mock_bpy

import bpy
from nexus3d import ai_agent, layered_paint, mesh_tools

class TestNexusCore(unittest.TestCase):
    
    def setUp(self):
        print("Setting up Nexus3D unit test...")

    def test_ai_agent_code_extraction(self):
        operator = ai_agent.NEXUS3D_OT_run_ai_prompt()
        
        raw_output = "Here is your script:\n```python\nimport bpy\nbpy.ops.mesh.primitive_cube_add()\n```\nEnjoy!"
        extracted = operator.extract_code(raw_output)
        
        self.assertEqual(extracted, "import bpy\nbpy.ops.mesh.primitive_cube_add()")

    def test_fallback_generator_lamp(self):
        operator = ai_agent.NEXUS3D_OT_run_ai_prompt()
        code = operator.fallback_procedural_generator("create a cyberpunk lamp")
        self.assertIn("primitive_cylinder_add", code)
        self.assertIn("Nexus_SciFi_Lamp", code)

    def test_fallback_generator_default(self):
        operator = ai_agent.NEXUS3D_OT_run_ai_prompt()
        code = operator.fallback_procedural_generator("random object")
        self.assertIn("primitive_monkey_add", code)

    def test_mesh_tools_operator_classes(self):
        self.assertTrue(hasattr(mesh_tools, "NEXUS3D_OT_smart_uv_unwrap"))
        self.assertTrue(hasattr(mesh_tools, "NEXUS3D_OT_quick_remesh"))

    def test_layered_paint_classes(self):
        self.assertTrue(hasattr(layered_paint, "NexusPaintLayer"))
        self.assertTrue(hasattr(layered_paint, "NEXUS3D_OT_add_paint_layer"))

if __name__ == '__main__':
    unittest.main()
