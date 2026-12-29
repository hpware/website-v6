import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { achievementFields, blogFields, foodFields, contributionFields } from './lib/websiteSchema';

const achievements = defineCollection({
	loader: glob({ base: './src/content/achievements', pattern: '*.md' }),
	schema: achievementFields,
});

const contributions = defineCollection({
	loader: glob({ base: './src/content/contributions', pattern: '*/*.md' }),
	schema: contributionFields,
});

const blog = defineCollection({
	// Load Markdown and MDX files in the `src/content/blog/` directory.
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) => blogFields.extend({ heroImage: image().optional() }),
});

const food = defineCollection({
	loader: glob({ base: './src/content/food', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) => foodFields.extend({ heroImage: image().optional() }),
});

export const collections = { blog, food, contributions, achievements };
