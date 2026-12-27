import fs from 'node:fs';
import path from 'node:path';

const URL = 'https://www.laiis.go.kr/lips/mlo/lcl/localGiftList.do';

async function main() {
  const res = await fetch(URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  // Match every <dl class="..."> that contains "지역사랑 상품권" in <dt>
  const dlMatches = [...html.matchAll(/<dl[^>]*>\s*<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>\s*<\/dl>/g)];
  const groups = [];
  for (const m of dlMatches) {
    const sidoLabel = m[1].replace(/<[^>]+>/g, '').trim();
    if (!sidoLabel.includes('상품권')) continue;
    const dd = m[2];
    const liMatches = [...dd.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)];
    const items = liMatches.map((lm) => {
      const li = lm[1];
      const hrefMatch = li.match(/href="([^"]+)"/);
      const href = hrefMatch ? hrefMatch[1].trim() : '';
      const strongMatch = li.match(/<strong[^>]*>([\s\S]*?)<\/strong>/);
      const region = strongMatch
        ? strongMatch[1].replace(/<[^>]+>/g, '').replace(/[\[\]]/g, '').trim()
        : '';
      const spanMatch = li.match(/<span[^>]*>([\s\S]*?)<\/span>/);
      const span = spanMatch ? spanMatch[1] : '';
      const types = [...span.matchAll(/<em[^>]*>([\s\S]*?)<\/em>/g)].map((e) =>
        e[1].replace(/<[^>]+>/g, '').trim()
      );
      const name = span
        .replace(/<em[^>]*>[\s\S]*?<\/em>/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return { region, name, types, url: href };
    });
    groups.push({ idx: groups.length + 1, sidoLabel, count: items.length, items });
  }

  const total = groups.reduce((acc, g) => acc + g.count, 0);
  const outPath = path.resolve('scripts/laiis-raw.json');
  fs.writeFileSync(outPath, JSON.stringify({ fetchedAt: new Date().toISOString(), total, groups }, null, 2), 'utf8');
  console.log(`Saved ${groups.length} groups, ${total} items to ${outPath}`);
  for (const g of groups) {
    console.log(`${String(g.idx).padStart(2, '0')}. ${g.sidoLabel} (${g.count}) -> first: ${g.items[0]?.region} / ${g.items[0]?.name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
