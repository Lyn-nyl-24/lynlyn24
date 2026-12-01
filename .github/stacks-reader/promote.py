"""Copy verified regular data files out of the renderer's isolated working tree."""
from pathlib import Path
import re
import shutil
import sys

source, target = map(Path, sys.argv[1:])
for file in source.rglob('*'):
    name = file.relative_to(source).as_posix()
    if file.is_symlink():
        raise ValueError('Unexpected symbolic link')
    if file.is_dir() and re.fullmatch(r'entries(?:/[0-9A-Z]{2})?', name):
        continue
    if not file.is_file() or not re.fullmatch(r'LICENSE\.txt|(?:catalog|latest|state|observed)\.json|entries/([0-9A-Z]{2})/\1[0-9A-Z]{2}\.gz', name):
        raise ValueError('Unexpected data branch path: ' + name)
    if name != 'latest.json':
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, destination)
