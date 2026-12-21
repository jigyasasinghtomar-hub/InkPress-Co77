export interface EditorialSection {
  name: string;
  navLabel: string;
  slug: string;
  description: string;
}

/**
 * Core editorial focus areas for InkPress&Co.
 * Slugs match real categories in PostgreSQL (preserving existing literature, philosophy, and culture slugs).
 */
export const EDITORIAL_SECTIONS: EditorialSection[] = [
  {
    name: 'Essays',
    navLabel: 'Essays',
    slug: 'essays',
    description: 'Independent essays and intellectual writing exploring ideas, observation, and reflective argument.',
  },
  {
    name: 'Journalism',
    navLabel: 'Journalism',
    slug: 'journalism',
    description: 'Thoughtful journalism, careful reporting, and grounded coverage of public affairs and communities.',
  },
  {
    name: 'Literature',
    navLabel: 'Literature',
    slug: 'literature',
    description: 'Literature, book reviews, narrative craft, translation notes, and readerly reflection.',
  },
  {
    name: 'Literary Criticism',
    navLabel: 'Criticism',
    slug: 'literary-criticism',
    description: 'Close reading, literary criticism, and examination of texts, style, and narrative form.',
  },
  {
    name: 'Philosophy',
    navLabel: 'Philosophy',
    slug: 'philosophy',
    description: 'Philosophy, ethics, epistemology, and enduring questions of human thought and ideas.',
  },
  {
    name: 'Culture',
    navLabel: 'Culture',
    slug: 'culture',
    description: 'Culture and society, public spaces, media criticism, and observations on shared civic life.',
  },
  {
    name: 'Interviews',
    navLabel: 'Interviews',
    slug: 'interviews',
    description: 'Long-form interviews and conversations with writers, scholars, artists, and independent thinkers.',
  },
  {
    name: 'Opinions',
    navLabel: 'Opinions',
    slug: 'opinions',
    description: 'Signed opinions, columns, and distinct perspectives on contemporary debates and cultural shifts.',
  },
];
