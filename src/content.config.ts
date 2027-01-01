import { defineCollection, type SchemaContext } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

function postSchema({ image }: SchemaContext) {
	return z.object({
		title: z.string(),
		description: z.string(),
		pubDate: z.coerce.date(),
		updatedDate: z.coerce.date().optional(),
		author: z.string().optional(),
		status: z.enum(["draft", "published", "archived"]).default("published"),
		uuid: z.string().optional(),
		heroImage: z.optional(image()),
	});
}

const blog = defineCollection({
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	schema: postSchema,
});

const food = defineCollection({
	loader: glob({ base: './src/content/food', pattern: '**/*.{md,mdx}' }),
	schema: (context) =>
		postSchema(context).extend({
			rating: z.number().min(0).max(5).optional(),
			priceRange: z.string().optional(),
			location: z.string().optional(),
		}),
});

const lessonText = z.object({
	title: z.string().trim().min(1),
	summary: z.string().trim().min(1),
});

const learning = defineCollection({
	loader: glob({ base: './src/content/learning', pattern: '*.md' }),
	schema: z.object({
		'zh-TW': lessonText,
		en: lessonText,
	}),
});

export const collections = { blog, food, learning };
