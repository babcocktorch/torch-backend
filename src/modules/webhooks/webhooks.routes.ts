import express, { Request, Response, Router } from "express";
import { env } from "../../config/env";
import { ResponseUtil } from "../../utils/response.util";
import { ArticlesService } from "../articles/articles.service";
import { isValidSanitySignature } from "./sanity-signature";

const router = Router();
const articlesService = new ArticlesService();

/**
 * POST /api/v2/webhooks/sanity
 *
 * Called by Sanity when a post is created, updated, published, unpublished
 * or deleted. Runs the same sync as the admin panel's Sync button, so the
 * admin list matches Sanity without anyone pressing it. The body is read
 * raw because the signature covers the exact bytes Sanity sent.
 */
router.post(
  "/sanity",
  express.raw({ type: "*/*", limit: "1mb" }),
  async (req: Request, res: Response) => {
    const secret = env.SANITY_WEBHOOK_SECRET;
    if (!secret) return ResponseUtil.error(res, "Webhook not configured", 503);

    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    const header = req.get("sanity-webhook-signature");
    if (!isValidSanitySignature(header, rawBody, secret)) {
      return ResponseUtil.error(res, "Invalid signature", 401);
    }

    try {
      const result = await articlesService.syncFromSanity();
      return ResponseUtil.success(res, { message: "Synced", ...result }, 200);
    } catch (error) {
      console.error("Webhook sync failed:", error);
      return ResponseUtil.error(res, "Sync failed", 500);
    }
  },
);

export default router;
