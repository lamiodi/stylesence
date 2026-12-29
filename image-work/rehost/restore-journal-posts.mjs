// Restore the three Journal posts (JournalPost rows) after the table was found
// holding a single junk row whose every field was an external URL.
//
//   node image-work/rehost/restore-journal-posts.mjs           preview only, changes nothing
//   node image-work/rehost/restore-journal-posts.mjs --write   back up, then repair
//   node image-work/rehost/restore-journal-posts.mjs --undo    remove only the rows this script added
//
// Text is the last good copy, from backend/scripts/production-cleanup.ts. A post
// whose slug already exists is left alone. Rows whose slug is a URL (the junk
// record) are unpublished, never deleted, so they stay as evidence.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WRITE = process.argv.includes('--write');
const UNDO = process.argv.includes('--undo');
if (WRITE && UNDO) { console.error('Use --write or --undo, not both.'); process.exit(1); }

const BASE = 'https://www.stylesence.com/media/products/';
const PREFIX = 'journal20261229-'; // ids of rows added here, so --undo is exact
const LAUNCH = Date.UTC(2026, 8, 28, 9); // the journal went live with the 2026-09-28 launch

const POSTS = [
  {
    slug: 'the-camille-edit',
    title: 'The Camille Edit — Polka Dots, Two Ways',
    category: 'Styling',
    readTime: 4,
    cover: 'camille-trouser-duo.webp',
    excerpt:
      'One draped polka-dot top, two silhouettes: the Camille skirt set and its trouser sibling. How to wear the signature print as a set — and as separates.',
    body: [
      'The Camille started as a single question: what if a coordinate did not have to stay a coordinate? The answer is one softly draped polka-dot top — collar, half-zip, sleeves that gather into cuffs — cut in a lightweight crepe-silk blend that moves like it remembers you.',
      'Worn with the matching flowing skirt, it reads romantic and unbroken, the print travelling from shoulder to hem. Swap the skirt for the high-waisted wide-leg trousers and the same top turns tailored — fluid from hip to hem, day into evening without a change of clothes.',
      'Both sets are cut to your measure — standard sizes XS to XXL, or bespoke measurements taken at order. Skirt length, waistband fit and neckline are all adjustable; tell the studio what you want and it is cut that way.',
      'The monochrome polka dot keeps everything in one register: high contrast, no shouting. Wear the set as intended, then let the top earn its keep with denim for months after. That is the point of good coordinates — nothing orphaned, everything employed.',
    ].join('\n\n'),
  },
  {
    slug: 'made-to-your-measure',
    title: 'Made to Your Measure — Sizing at Style Sence',
    category: 'Guide',
    readTime: 3,
    cover: 'camille-trouser-1.webp',
    excerpt:
      'Standard sizes XS–XXL or full bespoke measurements — how made-to-order sizing works, and what happens in the days after you order.',
    body: [
      'Every piece we sell is made to order — cut for one body, yours. Standard sizes run XS to XXL, and for most pieces that is all you need: our patterns are drafted for real proportions and refined with every order the studio completes.',
      'Prefer exact? Choose custom measurements at checkout. Depending on the piece we take bust, waist, hips, shoulder, sleeve length, skirt or trouser length and height — for gowns, heel height too, so the hem kisses the floor at exactly the right point. WhatsApp the studio before ordering if you would like help taking them; a two-minute conversation prevents a two-week disappointment.',
      'Standard production runs seven to ten working days. In a hurry? Express production takes two to three days on most pieces — the Àrẹ̀wà Set, which depends on the loom, asks for a conversation with the studio instead.',
      'When your order ships, you will hear from us by email, and tracking appears on your order page. Until then, the piece is on a cutting table in Lagos with your name on it.',
    ].join('\n\n'),
  },
  {
    slug: 'aso-oke-loom-to-body',
    title: 'Aso Oke, Loom to Body — Making the Àrẹ̀wà Set',
    category: 'Atelier',
    readTime: 6,
    cover: 'arewa-studio.webp',
    excerpt:
      'Hand-loomed by master weavers and finished in our Lagos studio, the Àrẹ̀wà Set takes ten to fourteen days to make. This is why.',
    body: [
      'Aso Oke — the hand-woven cloth of the Yoruba — cannot be hurried. The loom keeps a rhythm no machine can hold: warp by warp, weft by weft, the weaver builds a fabric with a texture you can feel with your eyes closed. It is cloth with a pulse.',
      'The Àrẹ̀wà Set begins on that loom. Master weavers work the cotton with metallic thread, producing a fabric with genuine weight and a quiet sheen — no two bolts identical, because no two days of weaving are. That irregularity is not a flaw; it is the signature of a human hand.',
      'From the loom, the cloth comes to our Lagos studio to be cut and finished into a structured skirt set that honours the weaving rather than fighting it. Seams are placed to respect the weave; the silhouette is sculpted, contemporary, meant to be worn to occasions that deserve it.',
      'Ten to fourteen working days is what honesty costs. Specialist dry cleaning only — this cloth is never machine-washed — stored flat or on a structured hanger, and it will outlive trends with its dignity intact. Àrẹ̀wà means “the one to look at.” We named it deliberately.',
    ].join('\n\n'),
  },
];

const require = createRequire(resolve(here, '../../backend/package.json'));
const pg = require('postgres');
const postgres = pg.default ?? pg;
const envText = readFileSync(resolve(here, '../../backend/.env'), 'utf8');
const dbUrl = envText.match(/^DATABASE_URL=["']?(.+?)["']?\s*$/m)?.[1];
if (!dbUrl) { console.error('DATABASE_URL not found in backend/.env'); process.exit(1); }
const sql = postgres(dbUrl, { max: 1, prepare: false });

const short = (s) => (typeof s === 'string' && s.length > 70 ? `${s.slice(0, 50)}… (${s.length} chars)` : s);

try {
  if (UNDO) {
    await sql.begin(async (tx) => {
      const gone = await tx`delete from "JournalPost" where id like ${PREFIX + '%'} returning slug`;
      console.log(`Removed ${gone.length} row(s) added by this script.`);
    });
  } else {
    const run = async (tx) => {
      const existing = await tx`select id, slug, title, "isPublished", "publishedAt" from "JournalPost" order by "publishedAt"`;
      console.log(`JournalPost rows now: ${existing.length}`);
      for (const r of existing) console.log(`  ${r.isPublished ? 'published    ' : 'unpublished  '} ${new Date(r.publishedAt).toISOString().slice(0, 10)}  ${short(r.slug)}`);

      const rows = [];
      const junk = existing.filter((r) => /^https?:\/\//i.test(r.slug));
      POSTS.forEach((p, i) => {
        if (existing.some((r) => r.slug === p.slug)) { console.log(`\nSKIP ${p.slug}: already exists, left as is`); return; }
        rows.push({
          id: `${PREFIX}${String(i + 1).padStart(2, '0')}`,
          slug: p.slug,
          title: p.title,
          excerpt: p.excerpt,
          body: p.body,
          category: p.category,
          coverImage: BASE + p.cover,
          readTime: p.readTime,
          isPublished: true,
          publishedAt: new Date(LAUNCH + i * 2 * 3600 * 1000),
        });
      });

      console.log('');
      for (const r of rows) {
        console.log(`${r.title}`);
        console.log(`  ${r.category.padEnd(8)} ${r.readTime} min  ${new Date(r.publishedAt).toISOString().slice(0, 10)}  ${r.coverImage.replace(BASE, '')}`);
      }
      console.log(`\nPosts to add: ${rows.length}`);
      console.log(`Junk rows to unpublish: ${junk.length}`);

      if (!WRITE) { console.log('PREVIEW ONLY: nothing was changed. Add --write to apply.'); return; }
      if (!rows.length && !junk.length) return;

      const all = await tx`select * from "JournalPost" order by "publishedAt"`;
      const file = resolve(here, `journal-post-backup-before-write-${Date.now()}.json`);
      writeFileSync(file, JSON.stringify(all, null, 2));
      console.log(`\nBackup saved (${all.length} existing rows): ${file}`);

      if (rows.length) {
        await tx`insert into "JournalPost" ${tx(rows, 'id', 'slug', 'title', 'excerpt', 'body', 'category', 'coverImage', 'readTime', 'isPublished', 'publishedAt')}`;
        console.log(`Added ${rows.length} post(s).`);
      }
      if (junk.length) {
        const off = await tx`update "JournalPost" set "isPublished" = false where id in ${tx(junk.map((j) => j.id))} returning id`;
        console.log(`Unpublished ${off.length} junk row(s).`);
      }
    };
    await sql.begin(run);
    if (WRITE) console.log('Done. The journal re-reads on the next visit.');
  }
} catch (e) {
  console.error(`\nSTOPPED, nothing was changed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
