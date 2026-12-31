"""Montana CAMA geodatabase: table names, row counts and columns, to find commercial buildings. Names only."""
import io, os, subprocess, sys, tempfile, urllib.request, zipfile
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pyogrio"], check=True)
import pyogrio
UA = {"User-Agent": "SeeBITDA open-data loader"}
raw = urllib.request.urlopen(urllib.request.Request(
    "https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/StatewideCama.zip", headers=UA), timeout=900).read()
tmp = tempfile.mkdtemp(); zipfile.ZipFile(io.BytesIO(raw)).extractall(tmp)
gdb = os.path.join(tmp, "StatewideCama.gdb")
for name, _ in pyogrio.list_layers(gdb):
    info = pyogrio.read_info(gdb, layer=name)
    print(f"TABLE {name}: {info['features']:,} rows; " + ", ".join(info["fields"])[:900])
