// Sanity article structure (adjust based on your schema)
export interface SanityArticle {
  _id: string;
  title: string;
  articleType: string;
  slug: string;
  authors?: {
    name: string;
    slug?: string;
    image?: any;
  }[];
  _type?: string; // Optional in case some articles don't have type set
  _createdAt: string;
  _updatedAt: string;
}

// Update visibility request
export interface UpdateVisibilityRequest {
  visibility: "public" | "private";
}

// Sync result
export interface SyncResult {
  created: number;
  updated: number;
  deleted: number;
  total: number;
}
