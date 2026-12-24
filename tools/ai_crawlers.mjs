// Can AI assistants' crawlers read the site? robots.txt, then a page fetched with each crawler's user agent
// (a firewall or bot protection can block them even when robots.txt allows). Status codes only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const robots = await (await fetch(`${SITE}/robots.txt`)).text();
console.log("robots.txt:\n" + robots);
const bots = { GPTBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
  "OAI-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  "ChatGPT-User": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  ClaudeBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Claude-User": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)",
  PerplexityBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Perplexity-User": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  "Google-Extended": "Mozilla/5.0 (compatible; Google-Extended)", Bingbot: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)" };
for (const [name, ua] of Object.entries(bots)) {
  for (const p of ["/", "/oklahoma/plumbing-heating-and-air", "/llms.txt", "/ebitda-multiples"]) {
    const r = await fetch(`${SITE}${p}`, { headers: { "user-agent": ua }, redirect: "manual" });
    const body = await r.text();
    console.log(`${name.padEnd(16)} ${p.padEnd(38)} ${r.status} ${body.length} bytes${/challenge|captcha|Checking your browser/i.test(body) ? " (bot challenge!)" : ""}`);
  }
}
