"""Montana CAMA file: which tables it holds and their columns (header lines only), to find commercial buildings."""
import io, urllib.request, zipfile
UA = {"User-Agent": "SeeBITDA open-data loader"}
raw = urllib.request.urlopen(urllib.request.Request(
    "https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/StatewideCama.zip", headers=UA), timeout=900).read()
z = zipfile.ZipFile(io.BytesIO(raw))
for i in z.infolist():
    print(f"{i.filename}  {i.file_size/1e6:.1f} MB")
    if i.filename.lower().endswith((".txt", ".csv")):
        with z.open(i) as f:
            print("   header:", f.readline().decode("latin-1").strip()[:600])
