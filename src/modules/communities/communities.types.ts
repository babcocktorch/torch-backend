// Community Types - Simplified for Directory Use

// Admin: Create Community
export interface CreateCommunityRequest {
  name: string;
  slug?: string; // Optional, auto-generate if not provided
  description?: string;
  logoUrl?: string;
  contactEmail?: string;
  category?: string;
  openToJoin?: boolean;
  bannerURL?: string;
  memberCount?: number;
}

// Admin: Update Community
export interface UpdateCommunityRequest {
  name?: string;
  slug?: string;
  description?: string;
  logoUrl?: string;
  contactEmail?: string;
  category?: string;
  openToJoin?: boolean;
  bannerURL?: string;
  memberCount?: number;
}
