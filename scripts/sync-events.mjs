
import fs from "node:fs/promises";
import * as cheerio from "cheerio";

const source =
  "https://sunsetcanyon.churchcenter.com/registrations/events";

const response = await fetch(source, {
  headers: {
    "User-Agent": "CanyonChurchEvents/1.0",
    "Accept": "text/html"
  }
});

if (!response.ok) {
  throw new Error(`Church Center returned ${response.status}`);
}

const html = await response.text();
const $ = cheerio.load(html);
const events = [];
const seen = new Set();

const cards = $("article").filter((_, card) =>
  $(card).find('a[href*="/registrations/events/"]').length > 0
);

if (!cards.length) {
  throw new Error("No event cards found. Check the Church Center page.");
}

cards.each((_, article) => {
  const card = $(article);

  card.find("style, script").remove();

  const featured = card.find("*").toArray().some(
    element => $(element).text().trim().toLowerCase() === "featured"
  );

  console.log(
    "Event:", card.text().trim(),
    "| Featured:", featured
  );

  if (!featured) return;

  const link = card.find(
    'a[href*="/registrations/events/"]'
  ).first();

  const href = link.attr("href");
  if (!href) return;

  const url = new URL(href, source).href;

  if (seen.has(url)) return;
  seen.add(url);

  const img = card.find("img").first();

  let image =
    img.attr("src") ||
    img.attr("data-src") ||
    "";

  if (!image) {
    card.find("[style]").each((_, element) => {
      const style = $(element).attr("style") || "";
      const match = style.match(
        /url\(["']?([^"')]+)["']?\)/
      );
      if (match && !image) image = match[1];
    });
  }

  if (image) {
    image = new URL(image, source).href;
    if (!image.startsWith("https://")) image = "";
  }

  const datePattern =
    /\b\d{1,2}(?:\s+[A-Za-z]+)?(?:\s+\d{4})?\s*[-–—]\s*\d{1,2}\s+[A-Za-z]+\s+\d{4}\b|\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/i;

  const date = card.find("*").toArray()
    .map(element => $(element).text().trim())
    .filter(value => {
      const match = value.match(datePattern);
      return match && match[0] === value;
    })
    .sort((a, b) => b.length - a.length)[0] || "";

  const title =
    card.find("h1,h2,h3,h4,h5,h6").first().text().trim() ||
    img.attr("alt")?.trim() ||
    link.text()
      .replace(/Featured\s*$/, "")
      .replace(datePattern, "")
      .trim();

  if (!title || !image) {
    throw new Error(
      `Missing title or artwork for featured event: ${url}`
    );
  }

  events.push({
    title,
    date,
    image,
    url,
    featured: true
  });
});

await fs.mkdir("docs", { recursive: true });

await fs.writeFile(
  "docs/events.json",
  JSON.stringify({
    updatedAt: new Date().toISOString(),
    events
  }, null, 2)
);

console.log(`Found ${cards.length} public event cards.`);
console.log(`Published ${events.length} featured events.`);

events.forEach(event => {
  console.log(`Featured: ${event.title}`);
  console.log(`Date: ${event.date}`);
});
