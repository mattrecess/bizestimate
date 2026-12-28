const b = await (await fetch(`https://www.seebitda.com/?t=${Date.now()}`)).text();
console.log("gtag ids in html:", [...new Set([...b.matchAll(/gtag\/js\?id=([A-Za-z0-9-]+)/g)].map((m) => m[1]))].join(", "));
console.log("config calls:", [...new Set([...b.matchAll(/gtag\(\\?'config\\?',\s*\\?'([^'\\]+)/g)].map((m) => m[1]))].join(", "));
