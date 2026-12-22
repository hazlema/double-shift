"""Run with blender --background --python-exit-code 1 --python art/export.py"""
import importlib
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from mesh import Model
out=ROOT.parent/'public'/'models'
out.mkdir(exist_ok=True,parents=True)
neutral='engine pile rail rock gantry relay launch kit amp cache rib crane'.split()
teams='runner sweeper breaker minion turret clock harvester terminal pad'.split()
arms='runner_arm sweeper_arm breaker_arm'.split()
# Pass names after -- to rebuild only those.
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for name in only or neutral+teams+arms:
    for i,team in enumerate(['ff711b','9555ed'] if name in teams else ['ff711b']):
        model=Model(size=1,team=team)
        importlib.import_module(name).build(model)
        model.export(out/(name+(str(i) if name in teams else '')+'.glb'))
