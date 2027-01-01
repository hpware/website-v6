import { getSecret } from "astro:env/server";
import { configureAuth } from "./configureCommentAuth";

export const commentAuth = configureAuth(getSecret);
