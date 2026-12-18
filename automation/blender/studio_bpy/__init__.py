"""Studio Blender automation package.

Modules that import ``bpy`` (scene building, rendering, export) are only
imported inside Blender. Pure modules (``job``, ``naming``, ``geometry``,
``spec``, ``colour``) have no Blender dependency and are unit-tested with pytest.
"""

__version__ = "0.1.0"
