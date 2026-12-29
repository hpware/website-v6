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
	imageAlt: z.string().optional(),
});

const learning = defineCollection({
	loader: glob({ base: './src/content/learning', pattern: '*.md' }),
	schema: ({ image }) => z.object({
		'zh-TW': lessonText,
		en: lessonText,
		diagram: z.enum(['bgp', 'dns', 'browser', 'deploy', 'routes', 'firewall']).optional(),
		image: z.union([z.url({ protocol: /^https$/ }), z.string().regex(/^\/(?!\/)/), image()]).nullish(),
	}),
});

export const collections = { blog, food, learning };
