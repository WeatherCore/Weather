import type { APIRoute } from 'astro';
import { essaysFeed } from '../../data/feeds';

export const GET: APIRoute = () => essaysFeed();
