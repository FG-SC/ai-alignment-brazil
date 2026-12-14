import {ThumbsDown, ThumbsUp} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {voteAction} from '@/actions/social';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/cn';

const pillClass =
  'inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors';

export function VoteButtons({
  postId,
  postAuthorId,
  upvotes,
  downvotes,
  currentProfileId,
  currentVote,
  loginNext,
}: {
  postId: string;
  postAuthorId: string;
  upvotes: number;
  downvotes: number;
  currentProfileId: string | null;
  currentVote: 1 | -1 | 0;
  loginNext: string;
}) {
  const t = useTranslations('Votes');
  const isAuthor = Boolean(currentProfileId && currentProfileId === postAuthorId);
  const canVote = Boolean(currentProfileId) && !isAuthor;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {canVote ? (
          <form action={voteAction.bind(null, postId, 1)}>
            <button
              type="submit"
              aria-pressed={currentVote === 1}
              className={cn(
                pillClass,
                currentVote === 1
                  ? 'border-primary bg-accent text-accent-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              <ThumbsUp aria-hidden="true" className="h-4 w-4" />
              <span>{t('helpful')}</span>
              <span className="tabular-nums text-muted-foreground">
                {upvotes}
              </span>
            </button>
          </form>
        ) : (
          <span className={cn(pillClass, 'border-border bg-card text-foreground')}>
            <ThumbsUp aria-hidden="true" className="h-4 w-4" />
            <span>{t('helpful')}</span>
            <span className="tabular-nums text-muted-foreground">{upvotes}</span>
          </span>
        )}

        {canVote ? (
          <form action={voteAction.bind(null, postId, -1)}>
            <button
              type="submit"
              aria-pressed={currentVote === -1}
              className={cn(
                pillClass,
                currentVote === -1
                  ? 'border-[#aeb4c4] bg-secondary text-secondary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              <ThumbsDown aria-hidden="true" className="h-4 w-4" />
              <span>{t('notHelpful')}</span>
              <span className="tabular-nums text-muted-foreground">
                {downvotes}
              </span>
            </button>
          </form>
        ) : (
          <span className={cn(pillClass, 'border-border bg-card text-foreground')}>
            <ThumbsDown aria-hidden="true" className="h-4 w-4" />
            <span>{t('notHelpful')}</span>
            <span className="tabular-nums text-muted-foreground">{downvotes}</span>
          </span>
        )}
      </div>

      {!currentProfileId ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          <Link
            href={{pathname: '/login', query: {next: loginNext}}}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('loginToVote')}
          </Link>
        </p>
      ) : isAuthor ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {t('authorCannotVote')}
        </p>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {t('disclaimer')}
      </p>
    </div>
  );
}
