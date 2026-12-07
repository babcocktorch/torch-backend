import { Request, Response } from 'express';
import { ReadsService } from './reads.service'; 
import { ResponseUtil } from '../../utils/response.util'; 
import { getClientIp } from '../../utils/ip.util';
import { isBot } from '../../utils/bot.util';

const readsService = new ReadsService();

export class ReadsController {
  async trackRead(req: Request, res: Response) {
    try {
      const { slug } = req.params as { slug: string };
      const ipAddress = getClientIp(req);

      // Crawlers would otherwise dominate Most Read; drop them silently.
      if (isBot(req.get('user-agent'))) {
        return ResponseUtil.success(res, { tracked: false, message: 'Ignored' }, 200);
      }

      const result = await readsService.trackRead(slug, ipAddress);
      return ResponseUtil.success(res, result, 201);
    } catch (error: any) {
      return ResponseUtil.error(res, error.message, 404);
    }
  }

  async getArticleStats(req: Request, res: Response) {
    try {
      const { id } = req.params as { id: string };
      const stats = await readsService.getArticleStats(id);
      return ResponseUtil.success(res, { stats });
    } catch (error: any) {
      return ResponseUtil.error(res, error.message, 404);
    }
  }
}