export const COLUMNS = ['ai', 'tech', 'security', 'people'] as const;
export type Column = (typeof COLUMNS)[number];

export interface NewsItem {
  /** Plain text. For a post, how it begins. */
  title: string;
  /** Always https */
  url: string;
  source: string;
  /** When it was published, in milliseconds. */
  at: number;
}

export interface News {
  /** When a source last answered. Null when none ever did. */
  readAt: number | null;
  columns: Record<Column, NewsItem[]>;
}
