import 'server-only';

import type {AuthorRef, CommentStatus, CommentWithAuthor} from '@/lib/types';
import {normalizeRelated} from '@/lib/post-cards';
import {createClient} from '@/lib/supabase/server';

interface RawComment {
  id: string;
  post_id: string;
  parent_id: string | null;
  depth: number;
  body: string;
  status: CommentStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  author: AuthorRef | AuthorRef[] | null;
}

/**
 * Fetch comments for a post and assemble the two-level thread. Comments are
 * filtered by RLS; hidden or removed comments never reach this function for
 * regular readers. Replies whose parent is unavailable are promoted to roots so
 * no visible discussion gets lost.
 */
export async function getPostComments(postId: string) {
  const supabase = await createClient();
  const {data, error} = await supabase
    .from('comments')
    .select(
      'id, post_id, parent_id, depth, body, status, created_at, updated_at, deleted_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url, deleted_at)',
    )
    .eq('post_id', postId)
    .eq('status', 'visible')
    .order('created_at', {ascending: true});

  if (error) {
    console.error('Comments query failed:', error.message);
    return {comments: [] as CommentWithAuthor[], visibleCount: 0};
  }

  const rows = (data ?? []) as RawComment[];
  const byId = new Map<string, CommentWithAuthor>();

  for (const row of rows) {
    const author = normalizeRelated(row.author);
    if (!author) continue;
    const comment: CommentWithAuthor = {
      id: row.id,
      post_id: row.post_id,
      parent_id: row.parent_id,
      depth: row.depth,
      body: row.body,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at,
      author,
      replies: [],
    };
    byId.set(comment.id, comment);
  }

  const roots: CommentWithAuthor[] = [];
  for (const row of rows) {
    const comment = byId.get(row.id);
    if (!comment) continue;
    if (row.parent_id && byId.has(row.parent_id)) {
      byId.get(row.parent_id)?.replies?.push(comment);
    } else if (!row.parent_id) {
      roots.push(comment);
    }
  }
  // Orphaned replies (parent filtered out) should still be visible as roots.
  for (const row of rows) {
    const comment = byId.get(row.id);
    if (!comment || !row.parent_id) continue;
    if (!byId.has(row.parent_id)) roots.push(comment);
  }

  const sortedRoots = roots.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  for (const root of sortedRoots) {
    root.replies?.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }

  const visibleCount = Array.from(byId.values()).filter(
    (comment) => !comment.deleted_at,
  ).length;

  return {comments: sortedRoots, visibleCount};
}
