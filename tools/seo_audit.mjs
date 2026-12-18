// Can AI assistants' crawlers and fetchers read a business page? Status code and whether the page's facts came back.
const SITE = process.env.SITE || "https://www.seebitda.com";
const bots = {
  "Googlebot": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Bingbot (ChatGPT search, Copilot)": "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "OAI-SearchBot (ChatGPT search)": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  "ChatGPT-User (ChatGPT browsing)": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "GPTBot (OpenAI training)": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.1; +https://openai.com/gptbot",
  "ClaudeBot (Anthropic)": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com",
  "Claude-User (Claude browsing)": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Claude-User/1.0; +Claude-User@anthropic.com",
  "PerplexityBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot",
};
for (const [name, ua] of Object.entries(bots)) {
  try {
    const r = await fetch(SITE + "/business/1316278", { headers: { "User-Agent": ua } });
    const b = await r.text();
    console.log(`${name}: HTTP ${r.status}, owner named: ${b.includes("Sam Minick")}, revenue shown: ${/revenue/i.test(b)}, ${Math.round(b.length / 1024)}KB`);
  } catch (e) { console.log(`${name}: ERROR ${e}`); }
}
