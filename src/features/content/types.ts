export type ContentStatus = "draft" | "published";

export type BlogPost = {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  body: string;
  status: ContentStatus;
  publishedAt?: string;
};

export type Reel = {
  id: string;
  slug: string;
  title: string;
  videoUrl: string;
  transcript?: string;
  status: ContentStatus;
  publishedAt?: string;
};
