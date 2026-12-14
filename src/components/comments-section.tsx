import {MessageSquare} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {deleteCommentAction} from '@/actions/social';
import {Link} from '@/i18n/navigation';
import {formatDate} from '@/lib/format';
import type {CommentWithAuthor} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {buttonVariants} from '@/components/ui/button';
import {MarkdownContent} from '@/components/markdown-content';
import {CommentForm} from '@/components/comment-form';
import {ReportDialog} from '@/components/report-dialog';

function CommentItem({
  comment,
  postId,
  locale,
  currentProfileId,
  isReply = false,
}: {
  comment: CommentWithAuthor;
  postId: string;
  locale: string;
  currentProfileId: string | null;
  isReply?: boolean;
}) {
  const t = useTranslations('Comments');
  const tCommon = useTranslations('Common');
  const uiLocale = useLocale();
  const deleted = Boolean(comment.deleted_at);
  const authorDeleted = Boolean(comment.author.deleted_at);
  const authorName = authorDeleted
    ? tCommon('deletedProfile')
    : comment.author.display_name;
  const own = Boolean(currentProfileId && currentProfileId === comment.author.id);

  const authorContent = (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar
        name={authorName}
        src={comment.author.avatar_url}
        size="sm"
        alt=""
      />
      <span className="truncate text-sm font-semibold text-foreground">
        {authorName}
      </span>
    </span>
  );

  return (
    <article
      className={
        isReply
          ? 'border-l border-border pl-4'
          : 'rounded-lg border border-border bg-card p-4 sm:p-5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {authorDeleted ? (
          authorContent
        ) : (
          <Link
            href={{
              pathname: '/people/[username]',
              params: {username: comment.author.username},
            }}
            className="transition-opacity hover:opacity-80"
          >
            {authorContent}
          </Link>
        )}
        <time
          dateTime={comment.created_at}
          className="text-xs text-muted-foreground"
        >
          {formatDate(comment.created_at, uiLocale, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
      </div>

      {deleted ? (
        <p className="mt-3 text-sm italic text-muted-foreground">
          {t('deletedPlaceholder')}
        </p>
      ) : (
        <MarkdownContent content={comment.body} compact className="mt-3" />
      )}

      {!deleted ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
          {currentProfileId && comment.depth === 0 ? (
            <details className="group/reply">
              <summary className="cursor-pointer list-none text-xs font-medium text-primary underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
                {t('reply')}
              </summary>
              <div className="mt-3 rounded-md border border-border bg-background p-3 sm:p-4">
                <CommentForm
                  locale={locale}
                  postId={postId}
                  parentId={comment.id}
                  isReply
                />
              </div>
            </details>
          ) : null}

          {own ? (
            <form action={deleteCommentAction.bind(null, comment.id)}>
              <button
                type="submit"
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-destructive hover:underline"
              >
                {t('delete')}
              </button>
            </form>
          ) : null}

          {!own && currentProfileId ? (
            <ReportDialog
              locale={locale}
              targetType="comment"
              targetId={comment.id}
            />
          ) : null}
        </div>
      ) : null}

      {comment.replies && comment.replies.length > 0 && !isReply ? (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          {comment.replies.map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              postId={postId}
              locale={locale}
              currentProfileId={currentProfileId}
              isReply
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function CommentsSection({
  postId,
  comments,
  visibleCount,
  currentProfileId,
  loginNext,
  locale,
}: {
  postId: string;
  comments: CommentWithAuthor[];
  visibleCount: number;
  currentProfileId: string | null;
  loginNext: string;
  locale: string;
}) {
  const t = useTranslations('Comments');

  return (
    <section id="comments" className="mt-14 border-t border-border pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2.5 font-serif text-2xl font-semibold tracking-tight text-foreground">
          <MessageSquare
            aria-hidden="true"
            className="h-5 w-5 text-muted-foreground"
          />
          {t('title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('count', {count: visibleCount})}
        </p>
      </div>

      <div className="mt-5">
        {currentProfileId ? (
          <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <CommentForm locale={locale} postId={postId} />
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed border-[#d3ccbe] bg-[#faf8f3] p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-muted-foreground">
              {t('loginPrompt')}
            </p>
            <Link
              href={{pathname: '/login', query: {next: loginNext}}}
              className={buttonVariants({variant: 'outline', size: 'sm'})}
            >
              {t('loginCta')}
            </Link>
          </div>
        )}
      </div>

      {comments.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <div className="mt-7 space-y-5">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              postId={postId}
              locale={locale}
              currentProfileId={currentProfileId}
            />
          ))}
        </div>
      )}
      <p className="mt-6 text-xs leading-5 text-muted-foreground">
        {t('replyDepthNotice')}
      </p>
    </section>
  );
}
