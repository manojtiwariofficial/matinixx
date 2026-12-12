import type { Request, Response } from 'express';
import type { ApiSuccessResponse } from '../../shared/contracts';
import { getIntegrationStatus } from '../config/env';
import { catalogRepository } from '../services/catalogRepository';
import { AppHttpError } from '../types/express';
import {
  assertValidId,
  paginateArray,
  parsePagination,
  sanitizeShortString,
} from '../validators/apiValidators';

function sendSuccess<T>(res: Response, data: T, pagination?: ApiSuccessResponse<T>['meta']): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: {
      ...(pagination ?? {}),
      dataSource: 'development_demo',
      timestamp: new Date().toISOString(),
    },
  };
  res.json(payload);
}

export const catalogController = {
  getSystemStatus(_req: Request, res: Response): void {
    sendSuccess(res, getIntegrationStatus());
  },

  listMovies(req: Request, res: Response): void {
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    const genre = sanitizeShortString(req.query.genre, 40) || undefined;
    const language = sanitizeShortString(req.query.language, 40) || undefined;
    const yearNum = Number(req.query.year);
    const year = Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : undefined;
    const featured = req.query.featured === 'true' ? true : undefined;
    const trending = req.query.trending === 'true' ? true : undefined;
    const kidsOnly = req.query.kids === 'true';

    const items = catalogRepository.getPublishedMovies({
      genre,
      language,
      year,
      featured,
      trending,
      kidsOnly,
    });
    const { slice, pagination } = paginateArray(items, page, limit);
    sendSuccess(res, slice, { pagination, dataSource: 'development_demo', timestamp: new Date().toISOString() });
  },

  getMovie(req: Request, res: Response): void {
    const id = assertValidId(req.params.id, 'movieId');
    const movie = catalogRepository.getMovieByIdOrSlug(id);
    if (!movie) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Published movie not found.');
    }
    sendSuccess(res, movie);
  },

  listSeries(req: Request, res: Response): void {
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    const genre = sanitizeShortString(req.query.genre, 40) || undefined;
    const language = sanitizeShortString(req.query.language, 40) || undefined;
    const yearNum = Number(req.query.year);
    const year = Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : undefined;
    const kidsOnly = req.query.kids === 'true';

    const items = catalogRepository.getPublishedSeries({ genre, language, year, kidsOnly });
    const { slice, pagination } = paginateArray(items, page, limit);
    sendSuccess(res, slice, { pagination, dataSource: 'development_demo', timestamp: new Date().toISOString() });
  },

  getSeries(req: Request, res: Response): void {
    const id = assertValidId(req.params.id, 'seriesId');
    const result = catalogRepository.getSeriesByIdOrSlug(id);
    if (!result) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Published series not found.');
    }
    sendSuccess(res, result);
  },

  getSeason(req: Request, res: Response): void {
    const id = assertValidId(req.params.id, 'seasonId');
    const result = catalogRepository.getSeasonById(id);
    if (!result) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Published season not found.');
    }
    sendSuccess(res, result);
  },

  getEpisode(req: Request, res: Response): void {
    const id = assertValidId(req.params.id, 'episodeId');
    const ep = catalogRepository.getEpisodeById(id);
    if (!ep) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Published episode not found.');
    }
    sendSuccess(res, ep);
  },

  listCategories(_req: Request, res: Response): void {
    sendSuccess(res, catalogRepository.getCategories());
  },

  listGenres(_req: Request, res: Response): void {
    sendSuccess(res, catalogRepository.getGenres());
  },

  listLanguages(_req: Request, res: Response): void {
    sendSuccess(res, catalogRepository.getLanguages());
  },

  listBanners(_req: Request, res: Response): void {
    sendSuccess(res, catalogRepository.getBanners());
  },

  search(req: Request, res: Response): void {
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    const q = sanitizeShortString(req.query.q, 100);
    const kidsOnly = req.query.kids === 'true';
    const items = catalogRepository.searchPublished(q, kidsOnly);
    const { slice, pagination } = paginateArray(items, page, limit);
    sendSuccess(res, slice, { pagination, dataSource: 'development_demo', timestamp: new Date().toISOString() });
  },

  recommendations(req: Request, res: Response): void {
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    const genre = sanitizeShortString(req.query.genre, 40) || undefined;
    const kidsOnly = req.query.kids === 'true';
    const items = catalogRepository.getRecommendations(genre, kidsOnly);
    const { slice, pagination } = paginateArray(items, page, limit);
    sendSuccess(res, slice, { pagination, dataSource: 'development_demo', timestamp: new Date().toISOString() });
  },

  listLiveChannels(req: Request, res: Response): void {
    const category = sanitizeShortString(req.query.category, 40) || undefined;
    sendSuccess(res, catalogRepository.getLiveChannels(category));
  },
};
