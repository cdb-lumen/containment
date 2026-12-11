"""Run the unmodified rough title locally, redirecting its outputs."""
import os, sys
from pathlib import Path
src=Path('tools/assets/aaa-art/real/title.py').resolve()
dest=Path('artifacts/nextgen/aaa-art/title-aaa/c-corridor').resolve()
os.environ['CONTAINMENT_ILLUSTRATION_OUTPUT']=str(dest)
code=src.read_text().replace("DEST = ROOT / 'artifacts/nextgen/aaa-art/final/real/title'", f"DEST = Path({str(dest)!r})", 1)
exec(compile(code,str(src),'exec'),{'__file__':str(src)})
