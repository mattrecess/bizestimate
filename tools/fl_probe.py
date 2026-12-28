"""Florida Sunbiz public data: SFTP listing (sftp.floridados.gov, the public login Florida publishes on dos.fl.gov) and
the corporate file's published record layout. Public metadata only."""
import html
import re
import subprocess
import sys
import urllib.request
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "paramiko"], check=True)
import paramiko  # noqa: E402

for url in ("https://dos.fl.gov/sunbiz/other-services/data-downloads/corporate-data-file/",
            "https://dos.fl.gov/sunbiz/other-services/data-downloads/"):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "seebitda-etl/1.0"})
        t = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
        t = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", "", t))))
        i = t.find("Corporate")
        print(url, "\n", t[i:i + 6000], "\n=====")
    except Exception as e:  # noqa: BLE001
        print(url, e)
try:
    tr = paramiko.Transport(("sftp.floridados.gov", 22))
    tr.connect(username="Public", password="PubAccess1845!")
    sf = paramiko.SFTPClient.from_transport(tr)
    for d in ("/", "/Public", "/Public/doc", "/Public/doc/cor", "/Public/doc/Quarterly", "/Public/doc/quarterly"):
        try:
            print(d, [(a.filename, a.st_size) for a in sf.listdir_attr(d)][:40])
        except Exception as e:  # noqa: BLE001
            print(d, e)
except Exception as e:  # noqa: BLE001
    print("sftp", e)
