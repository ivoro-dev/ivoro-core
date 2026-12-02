// Serves published blog posts and reels to ivoro.dev.
export async function GET() {
  return Response.json({ posts: [], reels: [] });
}
