"""Quality audit of the company pages offered to search engines (indexable): how much real data each page has,
which rule let it in, duplicate names, and the same for the 306 pages that earned Google clicks Aug-Nov.
Counts only: no names, contacts or financials."""
import os
import psycopg

CLICKED = [5192910,1299445,1448654,1443636,1312619,1440570,1439647,1442911,1436175,1286274,1365232,1345048,1307537,5207901,1423138,1314149,1442424,1289584,1402236,1317555,1313766,1323621,1443855,5193105,1288279,1324460,1435543,1347403,1391042,1314657,1319891,1319064,127454,1319718,1310881,1439199,1300190,1316030,1305852,1294534,1444141,1449389,1292486,1441396,1294409,1293645,1313940,1429530,1447324,1390221,5377033,1318717,1289060,1336385,1435014,1296110,1445583,1333711,1424243,5194735,1427084,1318769,5192804,1293127,1297134,1306530,1297105,1332889,1312564,1438000,1287798,1394854,1311411,1391185,5202465,1440557,1430299,1284316,1305891,1367527,1441545,5176686,1310955,1305479,1311015,1304045,1304021,1435724,1299667,1447067,1447222,1290017,1436995,1443824,5374566,1312613,1317147,1387441,1390790,1306680,5188208,1401608,1302076,1285862,1398113,1292625,1437473,1441603,1438642,1449520,1286485,1285067,1290184,5373956,1443637,1325956,1328579,1396637,1292282,1398686,1443256,5196001,1313354,1303250,1302551,1313697,5192727,7255449,1439855,1444136,1379818,1449191,1311229,1314499,1442222,1305121,1377461,1436710,1437768,1441083,1298503,1441642,5351578,1297608,1296130,1311202,1445198,1373496,1435723,1419545,1438369,1293597,1449310,1379445,1448467,1333849,1312360,1438276,1435793,1436078,1309702,1312197,1283582,1325147,1307622,1365413,1295825,1288902,1313718,1445900,1297681,1314709,1296504,1305603,1380206,1440281,5377495,1437381,5206223,1285020,1305517,1312508,1325323,1346165,1444581,1396677,1302471,1315418,1318654,1308357,1450719,1444001,1308189,1322932,1367081,1286349,1393418,1339817,1452736,1305646,1437828,5377647,1307634,1315258,1291965,5203511,5349791,1452729,1283644,1301355,1358899,1415056,1437700,5343292,1296628,1311030,1365814,5191012,1294795,1439150,1440992,1451326,1369943,5348857,1299956,1443843,7196746,5374988,1284779,1443907,5276897,1413439,1283773,1445595,5176118,1410051,5192898,1310086,1442205,1287803,1318413,1316720,1452784,1338839,1406715,1361895,1377958,1298069,1436103,1436134,1315636,1438812,1449903,1436822,1283969,1296667,1297069,1297434,1302148,1453061,1316096,5194467,1289158,1307878,5210508,5332522,1300885,1407266,1289890,1297679,5343244,5373059,1305980,1316724,1436738,1308464,5374556,1432224,1309511,1317676,1432761,1335230,1306693,1449983,1297927,1292884,1392997,1443385,1291703,1298428,1299869,1317697,1449266,1289389,1293141,1311894,5199465,1411078,1339766,1449605,1297512,1449962,1294650,1316577,1294226,1444977]
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
SPECIFIC = ["website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts"]
RECORD = SPECIFIC + ["form5500_people", "sba", "irs990", "benefits_insurance", "fdic", "ncua", "sec", "state_filing"]

FEATURES = """
  coalesce(b.owner_name, '') <> '' as owner,
  coalesce(b.website, '') <> '' as website,
  (coalesce(b.phone, '') <> '' or coalesce(b.site_phone, '') <> '') as phone,
  coalesce(b.est_revenue_mid, 0) >= 5000000 as big,
  (b.jobs_reported is not null or exists (select 1 from headcounts h where h.biz_key = b.biz_key)) as headcount,
  coalesce(b.est_method, '') = 'industry_average' as avg_guess,
  coalesce(b.naics, '') = '' as no_industry,
  (select count(distinct s.source) from business_sources s where s.biz_key = b.biz_key and s.source = any(%(record)s)) as records,
  exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = 'founded') as founded
"""

def report(cur, label, where, params):
    cur.execute(f"""
      with f as (select {FEATURES} from businesses b where {where})
      select count(*),
        count(*) filter (where owner), count(*) filter (where website), count(*) filter (where phone),
        count(*) filter (where big), count(*) filter (where headcount), count(*) filter (where avg_guess),
        count(*) filter (where no_industry), count(*) filter (where records = 0), count(*) filter (where records >= 2),
        count(*) filter (where founded),
        -- only a phone number qualified it: no owner, website, $5M+ revenue or public record
        count(*) filter (where phone and not owner and not website and not big and records = 0),
        -- facts beyond name/address/estimate
        count(*) filter (where (owner::int + website::int + phone::int + headcount::int + founded::int + least(records, 3)) <= 1),
        count(*) filter (where (owner::int + website::int + phone::int + headcount::int + founded::int + least(records, 3)) between 2 and 3),
        count(*) filter (where (owner::int + website::int + phone::int + headcount::int + founded::int + least(records, 3)) >= 4)
      from f""", params)
    r = cur.fetchone(); n = r[0] or 1
    pct = lambda v: f"{v:>9,} ({100*v/n:4.1f}%)"
    print(f"\n== {label}: {r[0]:,} pages")
    for name, v in zip(["owner named", "website", "phone", "$5M+ est. revenue", "headcount on record", "industry-average estimate",
                        "no industry code", "no public record", "2+ public records", "founding date",
                        "PHONE ONLY (no owner/site/5M+/record)", "THIN: 0-1 facts", "medium: 2-3 facts", "rich: 4+ facts"], r[1:]):
        print(f"  {name:40} {pct(v)}")

with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    p = dict(record=RECORD, clicked=CLICKED)
    report(cur, "1% sample of indexable pages", "b.indexable and b.id in (select id from businesses tablesample system (1) where indexable)", p)
    report(cur, "306 pages that earned Google clicks", "b.id = any(%(clicked)s)", p)
    report(cur, "clicked pages that are NOT indexable now", "b.id = any(%(clicked)s) and not b.indexable", p)
    cur.execute("""select count(*), sum(n) from (select lower(name), state, count(*) n from businesses
                   where indexable group by 1, 2 having count(*) > 1) d""")
    g, n = cur.fetchone()
    print(f"\nduplicate names (same name, same state, both indexable): {g or 0:,} names covering {n or 0:,} pages")
    cur.execute("""select count(*), sum(n) from (select lower(name), lower(coalesce(city,'')), state, count(*) n from businesses
                   where indexable group by 1, 2, 3 having count(*) > 1) d""")
    g, n = cur.fetchone()
    print(f"duplicate name + city (identical titles likely): {g or 0:,} names covering {n or 0:,} pages")
    cur.execute("select state, count(*) from businesses where indexable group by 1 order by 2 desc limit 5")
    print("most indexable pages by state:", ", ".join(f"{s} {c:,}" for s, c in cur.fetchall()))
