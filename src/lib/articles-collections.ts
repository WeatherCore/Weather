// src/lib/articles-collections.ts
// 把 articleCollections 里的专题解析成真实的站内文章对象；不存在的 slug 自动忽略。
import { articleCollections, type ArticleCollection } from '../data/collections';
import { getArticles, type Article } from '../data/articles';

export interface ResolvedCollectionEntry {
  slug: string;
  note: string;
  article: Article;
}

export interface ResolvedCollection {
  id: string;
  title: string;
  subtitle: string;
  items: ResolvedCollectionEntry[];
}

export function getResolvedCollections(): ResolvedCollection[] {
  const bySlug = new Map(getArticles().map((a) => [a.slug, a]));
  return articleCollections
    .map((collection: ArticleCollection) => {
      const items = collection.items
        .map((item) => {
          const article = bySlug.get(item.slug);
          return article ? { slug: item.slug, note: item.note, article } : null;
        })
        .filter((x): x is ResolvedCollectionEntry => Boolean(x));
      return { id: collection.id, title: collection.title, subtitle: collection.subtitle, items };
    })
    .filter((c) => c.items.length >= 2);
}

/** 某篇长文属于哪些专题。 */
export function collectionsForArticle(slug: string): ResolvedCollection[] {
  return getResolvedCollections().filter((c) => c.items.some((item) => item.slug === slug));
}
