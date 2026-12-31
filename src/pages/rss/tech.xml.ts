import type { APIRoute } from 'astro';
import { techFeed } from '../../data/feeds';

export const GET: APIRoute = () => techFeed();
