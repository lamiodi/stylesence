// Re-link self-hosted /media photos to the five products (ProductImage rows).
//
//   node image-work/rehost/relink-product-images.mjs           preview only, changes nothing
//   node image-work/rehost/relink-product-images.mjs --write   back up, then insert
//   node image-work/rehost/relink-product-images.mjs --undo    remove only the rows this script added
//
// Only touches "ProductImage". A product that already has photos is skipped.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WRITE = process.argv.includes('--write');
const UNDO = process.argv.includes('--undo');
if (WRITE && UNDO) { console.error('Use --write or --undo, not both.'); process.exit(1); }

const BASE = 'https://www.stylesence.com/media/products/';
const PREFIX = 'relink20261229-'; // ids of rows added here, so --undo is exact

// [file, colour, alt] — order = gallery order; the first is the shop thumbnail.
const L = 'lifestyle/';
const PLAN = {
  'the-arewa-set': [
    ['arewa-studio.webp', 'Red', 'The Àrẹ̀wà Set — Red — front view'],
    ['arewa-angle.webp', 'Red', 'The Àrẹ̀wà Set — Red — three-quarter view'],
  ],
  'the-ariella-dress-long': [
    ['ariella-long-2.webp', 'Powder Blue', 'The Ariella Long Dress — Powder Blue — front view'],
    ['ariella-long-1.webp', 'Powder Blue', 'The Ariella Long Dress — Powder Blue — back view'],
    [L + 'ariella-long-powder-blue-detail.webp', 'Powder Blue', 'The Ariella Long Dress — Powder Blue — detail view'],
    [L + 'ariella-long-off-white-lifestyle.webp', 'Off White', 'The Ariella Long Dress — Off White'],
    [L + 'ariella-long-red-lifestyle.webp', 'Red', 'The Ariella Long Dress — Red'],
    [L + 'ariella-long-blush-lifestyle.webp', 'Blush', 'The Ariella Long Dress — Blush'],
    [L + 'ariella-long-butter-yellow-lifestyle.webp', 'Butter Yellow', 'The Ariella Long Dress — Butter Yellow'],
  ],
  'the-ariella-dress-short': [
    [L + 'ariella-short-blush-detail.webp', 'Blush', 'The Ariella Short Dress — Blush'],
    ['ariella-short-video.mp4', 'Blush', 'The Ariella Short Dress — Blush — video'],
    [L + 'ariella-short-off-white-lifestyle.webp', 'Off White', 'The Ariella Short Dress — Off White'],
    [L + 'ariella-short-red-lifestyle.webp', 'Red', 'The Ariella Short Dress — Red'],
    [L + 'ariella-short-butter-yellow-lifestyle.webp', 'Butter Yellow', 'The Ariella Short Dress — Butter Yellow'],
    [L + 'ariella-short-powder-blue-lifestyle.webp', 'Powder Blue', 'The Ariella Short Dress — Powder Blue'],
  ],
  'the-camille-trouser-set': [
    ['camille-trouser-2.webp', 'Black & White', 'The Camille Trouser Set — Black & White'],
    [L + 'camille-trouser-black-white-detail.webp', 'Black & White', 'The Camille Trouser Set — Black & White — detail view'],
    ['camille-trouser-1.webp', 'Black & White', 'The Camille Trouser Set with the Camille Skirt Set'],
    ['camille-trouser-duo.webp', 'Black & White', 'The Camille Trouser Set with the Camille Skirt Set — second view'],
    ['camille-trouser-video.mp4', 'Black & White', 'The Camille Trouser Set — Black & White — video'],
    [L + 'camille-trouser-blue-cream-lifestyle.webp', 'Blue & Cream', 'The Camille Trouser Set — Blue & Cream'],
  ],
  'the-camille-skirt-set': [
    ['camille-skirt-1.webp', 'Blue & Cream', 'The Camille Skirt Set — Blue & Cream'],
    [L + 'camille-skirt-blue-cream-detail.webp', 'Blue & Cream', 'The Camille Skirt Set — Blue & Cream — detail view'],
    [L + 'camille-skirt-black-white-lifestyle.webp', 'Black & White', 'The Camille Skirt Set — Black & White'],
  ],
};

const require = createRequire(resolve(here, '../../backend/package.json'));
const pg = require('postgres');
const postgres = pg.default ?? pg;
const envText = readFileSync(resolve(here, '../../backend/.env'), 'utf8');
const dbUrl = envText.match(/^DATABASE_URL=["']?(.+?)["']?\s*$/m)?.[1];
if (!dbUrl) { console.error('DATABASE_URL not found in backend/.env'); process.exit(1); }
const sql = postgres(dbUrl, { max: 1, prepare: false });

const backup = async (db, label) => {
  const all = await db`select * from "ProductImage" order by "productId", position`;
  const file = resolve(here, `product-image-backup-${label}-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(all, null, 2));
  console.log(`Backup saved (${all.length} existing rows): ${file}`);
};

try {
  if (UNDO) {
    await sql.begin(async (tx) => {
      await backup(tx, 'before-undo');
      const gone = await tx`delete from "ProductImage" where id like ${PREFIX + '%'} returning id`;
      console.log(`Removed ${gone.length} rows added by this script.`);
    });
  } else {
    const run = async (tx) => {
      const rows = [];
      let n = 0;
      for (const [slug, items] of Object.entries(PLAN)) {
        const first = n;
        n += items.length;
        const [p] = await tx`select id, name from "Product" where slug = ${slug}`;
        if (!p) throw new Error(`Product not found: ${slug}`);
        const [{ count }] = await tx`select count(*)::int as count from "ProductImage" where "productId" = ${p.id}`;
        if (count > 0) { console.log(`\nSKIP ${p.name}: already has ${count} photo(s)`); continue; }
        const colours = (await tx`select distinct color from "ProductVariant" where "productId" = ${p.id}`).map((r) => r.color);
        console.log(`\n${p.name}`);
        items.forEach(([file, color, alt], position) => {
          if (!colours.includes(color)) throw new Error(`${slug}: colour "${color}" is not sold (${colours.join(', ')})`);
          rows.push({ id: PREFIX + String(first + position + 1).padStart(2, '0'), productId: p.id, url: BASE + file, alt, position, color });
          console.log(`  ${position + 1}. ${color.padEnd(14)} ${file}`);
        });
        for (const c of colours) if (!items.some((i) => i[1] === c)) console.log(`  ! no photo for ${c}`);
      }
      console.log(`\nPhotos to add: ${rows.length}`);
      if (!WRITE) { console.log('PREVIEW ONLY: nothing was changed. Add --write to apply.'); return; }
      if (!rows.length) return;
      await backup(tx, 'before-write');
      await tx`insert into "ProductImage" ${tx(rows, 'id', 'productId', 'url', 'alt', 'position', 'color')}`;
      console.log(`Adding ${rows.length} photos…`);
    };
    await sql.begin(run);
    if (WRITE) console.log('Done. Refresh the shop in a minute or two.');
  }
} catch (e) {
  console.error(`\nSTOPPED, nothing was changed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
