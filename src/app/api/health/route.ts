import {NextResponse} from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Liveness endpoint for containers, load balancers and uptime checks.
 * It deliberately does not expose configuration or query user data.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'ai-alignment-brazil',
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
