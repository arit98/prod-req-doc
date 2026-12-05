import type { Metadata } from 'next';
import { Studio } from '@/components/studio/Studio';

export const metadata: Metadata = { title: 'Studio' };

/**
 * The design studio is per-design state on the server path (session-gated) so
 * it opts out of instant prerendering — the artwork payload loads over the API.
 */
export const instant = false;

export default async function StudioPage({ params }: { params: Promise<{ designId: string }> }) {
  const { designId } = await params;
  return <Studio designId={designId} />;
}
