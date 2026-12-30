/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import type * as adminAuth from "../adminAuth.js";
import type * as adminPasskeys from "../adminPasskeys.js";
import type * as app from "../app.js";
import type * as blog from "../blog.js";
import type * as comments from "../comments.js";
import type * as crons from "../crons.js";
import type * as galleries from "../galleries.js";
import type * as nameservers from "../nameservers.js";
import type * as openrouter from "../openrouter.js";
import type * as pages from "../pages.js";
import type * as pcbs from "../pcbs.js";
import type * as photoMeta from "../photoMeta.js";
import type * as slides from "../slides.js";
import type * as slopReports from "../slopReports.js";
import type * as todos from "../todos.js";
import type * as translations from "../translations.js";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  adminAuth: typeof adminAuth;
  adminPasskeys: typeof adminPasskeys;
  app: typeof app;
  blog: typeof blog;
  comments: typeof comments;
  crons: typeof crons;
  galleries: typeof galleries;
  nameservers: typeof nameservers;
  openrouter: typeof openrouter;
  pages: typeof pages;
  pcbs: typeof pcbs;
  photoMeta: typeof photoMeta;
  slides: typeof slides;
  slopReports: typeof slopReports;
  todos: typeof todos;
  translations: typeof translations;
}>;
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
