import type { APIRoute } from "astro";

export const GET: APIRoute = ({ redirect }) =>
  redirect("/llms.txt?lang=zh-TW", 307);
