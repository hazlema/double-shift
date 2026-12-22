# Turns the OpenArt originals in art/openart into the clips the game loads.
#   python3 art/audio.py
# The two announcer takes are cut at their pauses, in reading order.
import subprocess
from pathlib import Path
import numpy as np

here=Path(__file__).parent/'openart'
out=Path(__file__).parent.parent/'public'/'audio'
out.mkdir(parents=True,exist_ok=True)
RATE=44100
takes={
    'voice-a.mp4':['first','multi2','multi3','multi4','multi5','spree15'],
    'voice-b.mp4':['taken','lost','overcharge','overtime','day','night'],
}
def run(*args,**kw):
    return subprocess.run(['ffmpeg','-v','error','-y',*map(str,args)],check=True,**kw)
def encode(source,name,filters,rate,channels=1,trim=()):
    run(*trim,'-i',source,'-af',filters,'-ar',RATE,'-ac',channels,'-c:a','libmp3lame','-b:a',rate,'-map_metadata','-1',out/(name+'.mp3'))

for take,names in takes.items():
    raw=run('-i',here/take,'-vn','-ac','1','-ar',RATE,'-f','f32le','-',capture_output=True).stdout
    x=np.frombuffer(raw,np.float32)
    hop=RATE//100
    rms=np.sqrt(np.mean(x[:len(x)//hop*hop].reshape(-1,hop)**2,axis=1))
    loud=np.flatnonzero(rms>rms.max()*.035)
    # A new phrase starts after 0.45 s without sound.
    groups=np.split(loud,np.flatnonzero(np.diff(loud)>45)+1)
    groups=[g for g in groups if len(g)>18]
    assert len(groups)==len(names),(take,[(g[0]/100,g[-1]/100) for g in groups])
    for g,name in zip(groups,names):
        start,end=max(0,g[0]/100-.03),g[-1]/100+.12
        print(name,round(start,2),round(end,2))
        encode(here/take,'say-'+name,
            f'afade=t=out:st={end-start-.1:.3f}:d=0.1,highpass=f=70,acompressor=threshold=-20dB:ratio=4:attack=4:release=120,'
            'aecho=0.85:0.5:62|117|190:0.24|0.15|0.09,loudnorm=I=-14:TP=-1.5:LRA=7','80k',trim=('-ss',start,'-t',end-start))

for name in ['pad','dash','taken','lost','repair','overcharge','scrap']:
    encode(here/f'sfx-{name}.mp3',name,'silenceremove=start_periods=1:start_threshold=-46dB,loudnorm=I=-17:TP=-1.5','80k')
encode(here/'sfx-ambience.mp3','ambience','loudnorm=I=-24:TP=-3','64k',2)
encode(here/'match.mp3','match','loudnorm=I=-17:TP=-1.5','112k',2)
encode(here/'menu.mp3','menu','loudnorm=I=-18:TP=-1.5','96k',2)
