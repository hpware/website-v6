import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = ({ redirect }) =>
  redirect("/llms.txt?lang=zh-TW", 307);

export const HEAD = GET;
