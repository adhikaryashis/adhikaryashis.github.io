# Blender MCP integration (agents only)

The Blender MCP connects an agent to the owner's **interactive** Blender 5.3.1 GUI, where Cycles runs on the CPU. Agents use it for authoring, inspection and review screenshots. Node cannot call it. The reproducible path is still the headless CLI adapter (see [blender.md](blender.md)).

## Tools that exist

| Tool                                                                                                                                                                              | Use                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcp__blender__execute_blender_code`                                                                                                                                              | Run Python in the GUI session. Use it to call `studio_bpy` functions; there is a `_for_cli` variant.                                                                                                    |
| `mcp__blender__get_objects_summary`                                                                                                                                               | The collection hierarchy and its objects.                                                                                                                                                               |
| `mcp__blender__get_object_detail_summary`                                                                                                                                         | Details of one object.                                                                                                                                                                                  |
| `mcp__blender__get_blendfile_summary_datablocks`, `..._missing_files`, `..._of_linked_libraries`, `..._path_info`, `..._usage_guess`                                              | File-level summaries. Each has a `_for_cli` variant.                                                                                                                                                    |
| `mcp__blender__get_screenshot_of_window_as_image`, `mcp__blender__get_screenshot_of_area_as_image`, `mcp__blender__get_screenshot_of_window_as_json`                              | Review screenshots and the UI layout.                                                                                                                                                                   |
| `mcp__blender__render_viewport_to_path`, `mcp__blender__render_thumbnail_to_path`                                                                                                 | Renders using the current scene settings. Avoid both on the full Cycles setup in the GUI: they block the session and can't be cancelled from Python. Use the headless `render` job for posters instead. |
| `mcp__blender__jump_to_tab_by_name`, `mcp__blender__jump_to_tab_by_space_type`, `mcp__blender__jump_to_view3d_object_by_name`, `mcp__blender__jump_to_view3d_object_data_by_name` | Navigate the UI.                                                                                                                                                                                        |
| `mcp__blender__get_python_api_docs`, `mcp__blender__search_api_docs`, `mcp__blender__search_manual_docs`                                                                          | Look up the bundled API and manual.                                                                                                                                                                     |

## Building in the GUI

The GUI runs the **same** builders as the headless job, so the results match:

```python
import sys; sys.path.insert(0, "<repo>/automation/blender")
from studio_bpy import gui
gui.reload_modules()                      # pick up edits on disk
gui.build("<repo>", ["living-pavilion"], show="living-pavilion")
gui.show_scene("hero-portal")             # switch the active scene and look through its camera
```

`gui.build` does the following, in order:

1. Refuses to run unless the session is the unsaved default startup scene or a saved, clean `studio.blend`.
2. Takes the `assets/.work/studio.blend.lock` lock with owner `gui`.
3. Writes a backup.
4. Builds the scenes.
5. Saves the file compressed.
6. Shows the scene.

## Rules

- Inspect before you change anything. Check `bpy.data.filepath` and `bpy.data.is_dirty` before opening, reverting or saving. If the GUI holds other unsaved work, stop and ask the owner.
- Never let the GUI and a headless job write `studio.blend` at the same time. While the GUI holds the lock, `asset:build` refuses to run. Release the lock with `gui.release_lock("<repo>")` once the GUI is saved.
- Headless render, export and validate jobs only read the saved file, so they can run while the GUI has the file open, provided it is saved.
- Don't destructively edit objects the pipeline didn't create. Put changes in `studio_bpy` or the JSON inputs, then rebuild.
