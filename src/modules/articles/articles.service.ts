import prisma from "../../config/database";
import { sanityClient, ARTICLES_QUERY } from "../../config/sanity";
import { SanityArticle, SyncResult } from "./articles.types";

const MOST_READ_WINDOW_DAYS = 7;

export class ArticlesService {
  /**
   * Fetch articles from Sanity and sync to database
   */
  async syncFromSanity(): Promise<SyncResult> {
    // Fetch articles from Sanity
    const sanityArticles: SanityArticle[] =
      await sanityClient.fetch(ARTICLES_QUERY);

    let created = 0;
    let updated = 0;

    for (const sanityArticle of sanityArticles) {
      const existingArticle = await prisma.article.findUnique({
        where: { sanityId: sanityArticle._id },
      });

      const type = (sanityArticle.articleType || "Post").toLowerCase();

      if (!existingArticle) {
        // Create new article
        await prisma.article.create({
          data: {
            sanityId: sanityArticle._id,
            title: sanityArticle.title,
            slug: sanityArticle.slug,
            author:
              sanityArticle.authors?.map((a) => a.name).join(", ") || null,
            type,
            visibility: "private", // Default to private
            isEditorsPick: false,
            isFeaturedOpinion: false,
            lastSyncedAt: new Date(),
          },
        });
        created++;
      } else {
        // Update existing article metadata (preserve visibility and editor's pick)
        await prisma.article.update({
          where: { sanityId: sanityArticle._id },
          data: {
            title: sanityArticle.title,
            slug: sanityArticle.slug,
            author:
              sanityArticle.authors?.map((a) => a.name).join(", ") || null,
            type,
            lastSyncedAt: new Date(),
          },
        });
        updated++;
      }
    }

    // A post deleted or unpublished in Sanity leaves the admin list, with
    // its reads, reactions and comments. If it is published again it comes
    // back as a new, private row. Skipped when Sanity returned nothing, so
    // an outage or a misconfigured dataset cannot empty the table.
    let deleted = 0;
    if (sanityArticles.length > 0) {
      const fetchedSanityIds = sanityArticles.map((a) => a._id);
      const result = await prisma.article.deleteMany({
        where: { sanityId: { notIn: fetchedSanityIds } },
      });
      deleted = result.count;
    }

    return {
      created,
      updated,
      deleted,
      total: sanityArticles.length,
    };
  }

  /**
   * List all articles (admin view)
   */
  async listArticles() {
    return prisma.article.findMany({
      orderBy: { lastSyncedAt: "desc" },
      select: {
        id: true,
        sanityId: true,
        title: true,
        slug: true,
        author: true,
        type: true,
        visibility: true,
        isEditorsPick: true,
        isFeaturedOpinion: true,
        lastSyncedAt: true,
      },
    });
  }

  /**
   * Public articles with their read count over the trailing window.
   * Powers the Most Read rails; reads older than the window are ignored so
   * the list reflects what people are reading now, not all-time totals.
   */
  async listArticlesByReadCount() {
    const since = new Date(Date.now() - MOST_READ_WINDOW_DAYS * 24 * 60 * 60 * 1000);

    const articles = await prisma.article.findMany({
      where: { visibility: "public" },
      select: {
        id: true,
        sanityId: true,
        title: true,
        slug: true,
        author: true,
        type: true,
        isEditorsPick: true,
        isFeaturedOpinion: true,
        lastSyncedAt: true,
        _count: {
          select: { reads: { where: { readAt: { gte: since } } } },
        },
      },
    });

    return articles
      .map(({ _count, ...article }) => ({ ...article, readCount: _count.reads }))
      .sort((a, b) => b.readCount - a.readCount);
  }

  /**
   * Update article visibility
   */
  async updateVisibility(articleId: string, visibility: "public" | "private") {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    return prisma.article.update({
      where: { id: articleId },
      data: { visibility },
    });
  }

  /**
   * Set article as Editor's Pick (exclusive - max three per time)
   * Only posts (type === 'post') can be set as Editor's Pick
   */
  async setEditorsPick(articleId: string) {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    // Check if article is a post
    if (article.type.toLowerCase() !== "post") {
      throw new Error("Only posts can be set as Editor's Pick");
    }

    // Check if article is already an Editor's Pick
    if (article.isEditorsPick) {
      throw new Error("This article is already an Editor's Pick");
    }

    // Use transaction to ensure atomicity
    return prisma.$transaction(async (tx: any) => {
      // Count current editor's picks
      const currentCount = await tx.article.count({
        where: { isEditorsPick: true },
      });

      // If we already have 3, find the oldest and remove it
      if (currentCount >= 3) {
        const excessCount = currentCount - 2;
        const oldestPicks = await tx.article.findMany({
          where: { isEditorsPick: true },
          orderBy: { lastSyncedAt: "asc" }, // Oldest first
          take: excessCount,
        });

        for (const pick of oldestPicks) {
          await tx.article.update({
            where: { id: pick.id },
            data: { isEditorsPick: false },
          });
        }
      }

      // Set new editor's pick
      return tx.article.update({
        where: { id: articleId },
        data: { isEditorsPick: true },
      });
    });
  }

  /**
   * Remove article from Editor's Pick
   */
  async removeEditorsPick(articleId: string) {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    if (!article.isEditorsPick) {
      throw new Error("This article is not an Editor's Pick");
    }

    return prisma.article.update({
      where: { id: articleId },
      data: { isEditorsPick: false },
    });
  }

  /**
   * Set article as Featured Opinion (exclusive - only one at a time)
   * Only opinions (type === 'opinion') can be set as Featured Opinion
   */
  async setFeaturedOpinion(articleId: string) {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    // Check if article is an opinion
    if (article.type.toLowerCase() !== "opinion") {
      throw new Error("Only opinions can be set as Featured Opinion");
    }

    // Check if article is already a Featured Opinion
    if (article.isFeaturedOpinion) {
      throw new Error("This article is already a Featured Opinion");
    }

    // Use transaction to ensure atomicity
    return prisma.$transaction(async (tx: any) => {
      // Count current editor's picks
      const currentCount = await tx.article.count({
        where: { isFeaturedOpinion: true },
      });

      // If we already have 2, find the oldest and remove it
      if (currentCount >= 2) {
        const excessCount = currentCount - 1;
        const oldestPicks = await tx.article.findMany({
          where: { isFeaturedOpinion: true },
          orderBy: { lastSyncedAt: "asc" }, // Oldest first
          take: excessCount,
        });

        for (const pick of oldestPicks) {
          await tx.article.update({
            where: { id: pick.id },
            data: { isFeaturedOpinion: false },
          });
        }
      }

      // Set new featured opinion
      return tx.article.update({
        where: { id: articleId },
        data: { isFeaturedOpinion: true },
      });
    });
  }

  /**
   * Remove article from Featured Opinion
   */
  async removeFeaturedOpinion(articleId: string) {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    if (!article.isFeaturedOpinion) {
      throw new Error("This article is not a Featured Opinion");
    }

    return prisma.article.update({
      where: { id: articleId },
      data: { isFeaturedOpinion: false },
    });
  }

  /**
   * Get public articles (for frontend)
   */
  async getPublicArticles() {
    return prisma.article.findMany({
      where: { visibility: "public" },
      orderBy: { lastSyncedAt: "desc" },
      select: {
        id: true,
        sanityId: true,
        title: true,
        slug: true,
        author: true,
        type: true,
        isEditorsPick: true,
        isFeaturedOpinion: true,
        lastSyncedAt: true,
      },
    });
  }

  /**
   * Get single public article by slug
   */
  async getPublicArticleBySlug(slug: string) {
    const article = await prisma.article.findUnique({
      where: { slug, visibility: "public" },
      select: {
        id: true,
        sanityId: true,
        title: true,
        slug: true,
        author: true,
        type: true,
        isEditorsPick: true,
        isFeaturedOpinion: true,
        lastSyncedAt: true,
      },
    });

    if (!article) {
      throw new Error("Article not found");
    }

    return article;
  }
}
