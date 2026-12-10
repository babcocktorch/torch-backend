import { createClient } from "@sanity/client";
import { env } from "./env";

export const sanityClient = createClient({
  projectId: env.SANITY_PROJECT_ID,
  dataset: env.SANITY_DATASET,
  apiVersion: env.SANITY_API_VERSION,
  token: env.SANITY_TOKEN,
  useCdn: false,
  // Published documents only. With a token, older API versions also
  // return drafts, which made unpublished edits sync as separate posts.
  perspective: "published",
});

/** Every post, for syncing visibility and editor flags into Postgres. */
export const ARTICLES_QUERY = `
  *[_type == "Post"]
  | order(_createdAt desc) {
    _id,
    title,
    // "Opinion" for the Opinions section, "Post" for everything else.
    // Falls back to the legacy articleType for posts not yet migrated.
    "articleType": select(
      coalesce(section, select(articleType == "Opinion" => "opinions", "other")) == "opinions" => "Opinion",
      "Post"
    ),
    "slug": slug.current,
    "authors": authors[]->{
      name
},
    _createdAt,
    _updatedAt
  }
`;
