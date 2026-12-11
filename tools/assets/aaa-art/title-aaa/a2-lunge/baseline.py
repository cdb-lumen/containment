"""Reproduce the selected scene's rough still, routing all writes to this candidate."""
import sys
import types
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
pick = here.with_name('a-lunge')
sys.path[:0] = [str(pick), str(here.parents[1] / 'cand-astra'), str(here.parents[1] / 'real')]

def selected_source(name):
    source = (pick / name).read_text().replace('title-aaa/a-lunge', 'title-aaa/a2-lunge')
    return compile(source, str(pick / name), 'exec')

shot = types.ModuleType('shot')
sys.modules['shot'] = shot
exec(selected_source('shot.py'), shot.__dict__)
exec(selected_source('scene.py'), {'__name__': '__main__', '__file__': str(pick / 'scene.py')})
