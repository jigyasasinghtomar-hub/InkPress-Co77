import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { categories, siteSettings, tags } from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seededChecked = false;

export async function ensureSeeded(): Promise<void> {
  if (seededChecked) return;
  if (!seedPromise) {
    seedPromise = runSeed().finally(() => {
      seedPromise = null;
    });
  }
  await seedPromise;
}

/**
 * Seeds only publication taxonomy (categories, tags) and base site settings.
 * Never inserts fictional user profiles, fake portraits, or AI-generated articles.
 */
async function runSeed(): Promise<void> {
  try {
    const editorialCategories = [
      {
        name: 'Essays',
        slug: 'essays',
        description: 'Independent essays and intellectual writing exploring ideas, observation, and reflective argument.',
        imageUrl: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
      },
      {
        name: 'Journalism',
        slug: 'journalism',
        description: 'Thoughtful journalism, careful reporting, and grounded coverage of public affairs and communities.',
        imageUrl: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
      },
      {
        name: 'Literature',
        slug: 'literature',
        description: 'Literature, book reviews, narrative craft, translation notes, and readerly reflection.',
        imageUrl: '/src/assets/images/editorial_literature_ink_1795503615755.jpg',
      },
      {
        name: 'Literary Criticism',
        slug: 'literary-criticism',
        description: 'Close reading, literary criticism, and examination of texts, style, and narrative form.',
        imageUrl: '/src/assets/images/editorial_literature_ink_1795503615755.jpg',
      },
      {
        name: 'Philosophy',
        slug: 'philosophy',
        description: 'Philosophy, ethics, epistemology, and enduring questions of human thought and ideas.',
        imageUrl: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
      },
      {
        name: 'Culture',
        slug: 'culture',
        description: 'Culture and society, public spaces, media criticism, and observations on shared civic life.',
        imageUrl: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
      },
      {
        name: 'Interviews',
        slug: 'interviews',
        description: 'Long-form interviews and conversations with writers, scholars, artists, and independent thinkers.',
        imageUrl: '/src/assets/images/editorial_science_observatory_1795503616965.jpg',
      },
      {
        name: 'Opinions',
        slug: 'opinions',
        description: 'Signed opinions, columns, and distinct perspectives on contemporary debates and cultural shifts.',
        imageUrl: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
      },
      {
        name: 'Technology',
        slug: 'technology',
        description: 'Systems architecture, humane software design, and the craft of enduring tools.',
        imageUrl: '/src/assets/images/editorial_ai_reasoning_1795503615679.jpg',
      },
      {
        name: 'Artificial Intelligence',
        slug: 'artificial-intelligence',
        description: 'Machine intelligence, reasoning, interpretability, and human-centered automation.',
        imageUrl: '/src/assets/images/editorial_ai_reasoning_1795503615679.jpg',
      },
      {
        name: 'Science',
        slug: 'science',
        description: 'Natural history, empirical discovery, research methodology, and fieldwork.',
        imageUrl: '/src/assets/images/editorial_science_observatory_1795503616965.jpg',
      },
      {
        name: 'History',
        slug: 'history',
        description: 'Archival essays on print culture, libraries, scientific instruments, and civic memory.',
        imageUrl: '/src/assets/images/editorial_science_observatory_1795503616965.jpg',
      },
      {
        name: 'Art & Creativity',
        slug: 'art-and-creativity',
        description: 'Typography, studio practice, photography, and the discipline of making.',
        imageUrl: '/src/assets/images/editorial_literature_ink_1795503615755.jpg',
      },
    ];

    for (const cat of editorialCategories) {
      await db.insert(categories).values(cat).onConflictDoNothing({ target: categories.slug });
    }

    const [{ value: tagCount }] = await db.select({ value: count() }).from(tags);
    if (Number(tagCount) > 0) {
      seededChecked = true;
      return;
    }

    const seedTags = [
      { name: 'Long Form', slug: 'long-form' },
      { name: 'Systems Design', slug: 'systems-design' },
      { name: 'Research', slug: 'research' },
      { name: 'Writing Craft', slug: 'writing-craft' },
      { name: 'Open Web', slug: 'open-web' },
      { name: 'Reading', slug: 'reading' },
      { name: 'Typography', slug: 'typography' },
      { name: 'Libraries', slug: 'libraries' },
      { name: 'Ethics', slug: 'ethics' },
      { name: 'Translation', slug: 'translation' },
    ];

    for (const t of seedTags) {
      await db.insert(tags).values(t).onConflictDoNothing({ target: tags.slug });
    }

    await db
      .insert(siteSettings)
      .values({
        key: 'editorial_config',
        value: {
          siteName: 'InkPress&Co',
          tagline: 'Independent essays, reporting, and commentary.',
          announcementBanner: '',
          allowRegistrations: true,
          moderationMode: 'post_publish',
        },
      })
      .onConflictDoNothing({ target: siteSettings.key });

    seededChecked = true;
  } catch (err) {
    console.error('Seed check error:', err);
  }
}
