import type { CompanionRequest } from '@workspace/video-project';
export const requestKinds = {
  feedback: 'Text change',
  component: 'Component',
  storyboard: 'Storyboard',
  voice: 'Voice take',
  shorts: 'Clips',
};
const statuses = {
  created: 'Pending dispatch',
  sending: 'Sending',
  sent: 'Queued in chat',
  waiting: 'Waiting in chat',
  running: 'In progress',
  completed: 'Result received',
  failed: 'Failed',
  cancelled: 'Cancelled',
  'delivery-unknown': 'Delivery unconfirmed',
};
export function RequestReceipt({
  request: r,
  onRanges,
}: {
  request: CompanionRequest;
  onRanges?: (r: NonNullable<CompanionRequest['ranges']>) => void;
}) {
  return (
    <li className="studio-receipt">
      <strong>
        {requestKinds[r.kind]} · {statuses[r.status]}
      </strong>
      <p>{r.message}</p>
      <small>
        {r.provider} · {r.engine} · {(r.selection.timeMs / 1000).toFixed(2)} s · revision{' '}
        {r.baseRevision.slice(0, 8)}
      </small>
      {r.note && <p>{r.note}</p>}
      {r.proposalId && (
        <p>Proposal {r.proposalId.slice(0, 8)} is available under “Review proposals”.</p>
      )}
      {r.resultRevision && <p>Saved revision {r.resultRevision.slice(0, 8)}</p>}
      {r.assetId && <p>Imported audio {r.assetId.slice(0, 8)}</p>}
      {r.voice && (
        <p>
          {r.voice.provider} · {r.voice.durationMs} ms ·{' '}
          {r.voice.captionSource === 'transcription'
            ? 'Transcribed captions'
            : 'Provider alignment'}
        </p>
      )}
      {r.ranges && onRanges && (
        <button type="button" className="edit-button" onClick={() => onRanges(r.ranges!)}>
          Review {r.ranges.length} clips
        </button>
      )}
    </li>
  );
}
