import type { APIRoute } from 'astro';
import { allArticlesFeed } from '../data/feeds';

export const GET: APIRoute = () => allArticlesFeed();
