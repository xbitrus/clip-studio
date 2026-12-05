'use client';
import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { ArrowRight, Film, Link2, Scissors, Upload, WandSparkles } from 'lucide-react';
import { batchKey } from '../lib/batch-draft';
import { RangeEditor } from './range-editor';
import { useShorts } from '../hooks/use-shorts';
import { useClipPreview } from '../hooks/use-clip-preview';
import { SchedulePanel } from './schedule-panel';
import { ManualCaption } from './manual-caption';
import { OpenAISettings } from './openai-settings';
import { clipOverlays } from '../lib/local-export';
import type { AspectRatio } from '@/features/video/lib/aspect-ratios';
import { CropFrame } from './crop-frame';
import '../clipper-workspace.css';
import '../clipper-ranges.css';
import '../clipper-panels.css';
function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return (
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}
export function ShortsWorkspace({
  ownerId,
  sourceId,
  analysisAvailable,
  localMode = false,
  hostedMode = false,
}: {
  ownerId?: string;
  sourceId?: string;
  analysisAvailable?: boolean;
  localMode?: boolean;
  hostedMode?: boolean;
}) {
  const studio = useShorts(ownerId, sourceId),
    video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState('');
  const [aiAvailable, setAiAvailable] = useState(!!analysisAvailable);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [captionSize, setCaptionSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [captionColor, setCaptionColor] = useState<'white' | 'yellow'>('white');
  const [speakerName, setSpeakerName] = useState('');
  const [speakerTitle, setSpeakerTitle] = useState('');
  const [credit, setCredit] = useState('');
  const [overlayError, setOverlayError] = useState('');
  const [layout, setLayout] = useState<{ ratio: AspectRatio; fit: 'cover' | 'contain' }>({
    ratio: '9:16',
    fit: 'cover',
  });
  const [focalPoint, setFocalPoint] = useState({ x: 0.5, y: 0.5 });
  const updateLayout = useCallback((ratio: AspectRatio, fit: 'cover' | 'contain') => {
    setLayout({ ratio, fit });
  }, []);
  const mediaMode = localMode || hostedMode;
  const asset = studio.asset;
  const clipPreview = useClipPreview(video, asset?.id);
  return (
    <section lang="en" className="studio-workspace shorts-workspace">
      <header className="studio-heading library-heading clipper-header">
        <div>
          <h1>Clip studio</h1>
          <p>Find the moments worth sharing.</p>
        </div>
        {asset && (
          <button
            type="button"
            className="edit-button"
            disabled={!!studio.busy}
            onClick={() => {
              studio.reset();
              setCaptionsEnabled(false);
              setSpeakerName('');
              setSpeakerTitle('');
              setCredit('');
              setOverlayError('');
              setFocalPoint({ x: 0.5, y: 0.5 });
            }}
          >
            Change video
          </button>
        )}
      </header>
      {localMode && <OpenAISettings configured={aiAvailable} onChange={setAiAvailable} />}
      {studio.storageFailed && <p role="status">Could not save this batch in your browser.</p>}
      {studio.error && (
        <p className="shorts-error" role="alert">
          {studio.error}
        </p>
      )}
      {overlayError && (
        <p className="shorts-error" role="alert">
          {overlayError}
        </p>
      )}
      <p role="status" aria-live="polite" className="shorts-status">
        {studio.busy}
      </p>
      {!asset ? (
        <div className="clipper-welcome">
          <div className="clipper-welcome-icon">
            <Film size={25} strokeWidth={1.5} aria-hidden="true" />
          </div>
          <h2>Start with a video</h2>
          <p className="clipper-intro">
            Bring in a recording, find your best moments, and turn them into clips ready to share.
          </p>
          <div className="shorts-import clipper-import">
            <section className="clipper-import-file">
              <div className="clipper-import-symbol">
                <Upload size={21} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h3>Upload a video</h3>
              <p>Choose a file from your computer.</p>
              <label className="edit-upload studio-primary">
                Choose video <ArrowRight size={16} aria-hidden="true" />
                <input
                  aria-label="Upload video"
                  type="file"
                  disabled={!!studio.busy}
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void studio.load(file);
                    e.target.value = '';
                  }}
                />
              </label>
              <small>MP4, MOV, or WebM</small>
            </section>
            <form
              className="clipper-import-link"
              onSubmit={(e) => {
                e.preventDefault();
                void studio.load(url);
              }}
            >
              <div className="clipper-import-symbol">
                <Link2 size={21} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h3>Import a link</h3>
              <p>Bring in a video from the web.</p>
              <label>
                <span className="sr-only">
                  {mediaMode ? 'YouTube, X, or Twitch link' : 'YouTube link'}
                </span>
                <input
                  type="text"
                  inputMode="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={
                    mediaMode
                      ? 'Paste a YouTube, X, or Twitch link'
                      : 'https://www.youtube.com/watch?v=…'
                  }
                />
              </label>
              <button className="edit-button" disabled={!!studio.busy} type="submit">
                Import link <ArrowRight size={16} aria-hidden="true" />
              </button>
              <small>{mediaMode ? 'YouTube, X, or Twitch' : 'YouTube'}</small>
            </form>
          </div>
          <div className="clipper-welcome-footer">
            <Link href="/assets">
              Choose from your library <ArrowRight size={14} aria-hidden="true" />
            </Link>
            {aiAvailable && (
              <Link href="/clip-studio?review=shorts">
                <WandSparkles size={14} aria-hidden="true" /> Suggest clips with AI
              </Link>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="shorts-layout">
            <section className="shorts-source">
              <div className="clipper-source-heading">
                <div className="clipper-source-icon">
                  <Film size={17} aria-hidden="true" />
                </div>
                <div className="clipper-source-title">
                  <span>Source video</span>
                  <h2 title={asset.name}>{asset.name}</h2>
                </div>
                <span className="clipper-source-meta">{clock(asset.durationMs!)}</span>
              </div>
              <div className="clipper-player">
                <CropFrame
                  sourceWidth={asset.width}
                  sourceHeight={asset.height}
                  ratio={layout.ratio}
                  focalPoint={focalPoint}
                  onFocalPointChange={setFocalPoint}
                  enabled={mediaMode && layout.fit === 'cover'}
                >
                  <video
                    key={asset.id}
                    ref={video}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label="Source video"
                    src={'/api/studio/assets/' + asset.id}
                  />
                </CropFrame>
                {mediaMode && layout.fit === 'contain' && (
                  <p className="clipper-crop-instruction">
                    Showing the full video. Select Fill canvas to adjust the crop frame.
                  </p>
                )}
              </div>
              {clipPreview.error && <p role="alert">{clipPreview.error}</p>}
              <p className="shorts-duration">
                {clock(asset.durationMs!)}{' '}
                <span>
                  · {asset.width} × {asset.height}
                </span>
              </p>
              <div className="shorts-transcript">
                <h2>Transcript</h2>
                {hostedMode && (
                  <p>
                    Automatic transcription is not available in this test; add captions manually
                    below.
                  </p>
                )}
                {asset.hasAudio ? (
                  <>
                    {localMode && <p>Transcribing sends audio to OpenAI. API charges may apply.</p>}
                    {localMode && !aiAvailable && (
                      <p>
                        Add an OpenAI API key to use automatic transcription, or add captions
                        manually below.
                      </p>
                    )}
                    {!studio.transcribed && (
                      <p>You can add captions before creating your projects.</p>
                    )}
                    <button
                      className="edit-button"
                      type="button"
                      disabled={!!studio.busy || hostedMode || (localMode && !aiAvailable)}
                      onClick={() => {
                        if (
                          studio.cues.length &&
                          !window.confirm(
                            'Transcribing again replaces the current captions. Continue?'
                          )
                        )
                          return;
                        void studio.transcribe();
                      }}
                    >
                      {studio.transcribed ? 'Transcribe again' : 'Transcribe audio'}
                    </button>
                  </>
                ) : (
                  <p>This video has no audio track. You can add captions manually.</p>
                )}
                {studio.transcribed &&
                  (studio.cues.length ? (
                    <ol>
                      {studio.cues.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (video.current) video.current.currentTime = c.startMs / 1000;
                            }}
                            aria-label={'Go to ' + clock(c.startMs)}
                          >
                            {clock(c.startMs)}
                          </button>
                          {mediaMode ? (
                            <>
                              <label>
                                Caption at {clock(c.startMs)}
                                <textarea
                                  maxLength={300}
                                  value={c.text}
                                  onChange={(event) => studio.editCaption(c.id, event.target.value)}
                                />
                              </label>
                              <button
                                type="button"
                                className="edit-button"
                                onClick={() => studio.removeCaption(c.id)}
                                aria-label={'Remove caption at ' + clock(c.startMs)}
                              >
                                Remove caption
                              </button>
                            </>
                          ) : (
                            <span>{c.text}</span>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p>No captions yet.</p>
                  ))}
              </div>
              {mediaMode && (
                <fieldset className="shorts-settings">
                  <legend>On-video text</legend>
                  <label>
                    <input
                      type="checkbox"
                      checked={captionsEnabled}
                      disabled={!studio.cues.length}
                      onChange={(event) => setCaptionsEnabled(event.target.checked)}
                    />{' '}
                    Include edited captions
                  </label>
                  <label>
                    Caption size
                    <select
                      value={captionSize}
                      onChange={(event) =>
                        setCaptionSize(event.target.value as 'small' | 'medium' | 'large')
                      }
                    >
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                    </select>
                  </label>
                  <label>
                    Caption color
                    <select
                      value={captionColor}
                      onChange={(event) =>
                        setCaptionColor(event.target.value as 'white' | 'yellow')
                      }
                    >
                      <option value="white">White</option>
                      <option value="yellow">Yellow</option>
                    </select>
                  </label>
                  <label>
                    Name
                    <input
                      maxLength={100}
                      value={speakerName}
                      onChange={(event) => setSpeakerName(event.target.value)}
                    />
                  </label>
                  <label>
                    Title
                    <input
                      maxLength={100}
                      value={speakerTitle}
                      onChange={(event) => setSpeakerTitle(event.target.value)}
                    />
                  </label>
                  <label>
                    Credit
                    <input
                      maxLength={100}
                      value={credit}
                      onChange={(event) => setCredit(event.target.value)}
                    />
                  </label>
                  <p>
                    Names and credits appear for the whole clip. Captions follow their transcript
                    timing.
                  </p>
                </fieldset>
              )}
              {mediaMode && (
                <ManualCaption
                  duration={asset.durationMs!}
                  disabled={!!studio.busy}
                  onAdd={(startMs, endMs, text) => {
                    studio.addCaption(startMs, endMs, text);
                    setCaptionsEnabled(true);
                  }}
                />
              )}
            </section>
            <RangeEditor
              sourceId={asset.id}
              captions={studio.cues}
              key={asset.id + (studio.suggestions ? ':suggested' : '')}
              storageKey={ownerId ? batchKey(ownerId) + ':' + asset.id : undefined}
              suggestions={studio.suggestions}
              duration={asset.durationMs!}
              position={() => Math.round((video.current?.currentTime ?? 0) * 1000)}
              onPreview={clipPreview.preview}
              onLayoutChange={updateLayout}
              onExport={
                mediaMode
                  ? (startMs, endMs, ratio, fit) => {
                      try {
                        const overlays = clipOverlays(
                          studio.cues,
                          startMs,
                          endMs,
                          { name: speakerName, title: speakerTitle, credit },
                          captionsEnabled,
                          { size: captionSize, color: captionColor }
                        );
                        setOverlayError('');
                        void studio.exportLocal(startMs, endMs, ratio, fit, overlays, focalPoint);
                      } catch (error) {
                        setOverlayError(
                          error instanceof Error ? error.message : 'Could not prepare captions.'
                        );
                      }
                    }
                  : undefined
              }
              chatAvailable={localMode && aiAvailable}
              busy={!!studio.busy}
              create={studio.create}
            />
          </div>
          {mediaMode && studio.exports.length > 0 && (
            <section className="shorts-results" aria-label="Exported clips">
              <h2>Exported clips</h2>
              <ul>
                {studio.exports.map((clip) => (
                  <li className="project-row" key={clip.id}>
                    <Scissors size={18} aria-hidden="true" />
                    <span className="project-row-title">{clip.name}</span>
                    <a
                      className="edit-button"
                      href={'/api/studio/assets/' + encodeURIComponent(clip.id)}
                      download={clip.name}
                    >
                      Download clip
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {studio.projects.length > 0 && (
            <section className="shorts-results" aria-label="Created projects">
              <h2>Created projects</h2>
              <ul>
                {studio.projects.map((p) => (
                  <li className="project-row" key={p.document.id}>
                    <Scissors size={18} aria-hidden="true" />
                    <span className="project-row-title">
                      <strong>{p.document.title}</strong>
                      <small>{clock(p.document.durationMs)}</small>
                    </span>
                    <Link
                      className="edit-button"
                      href={
                        '/designer/' + p.document.id + '?shorts=' + encodeURIComponent(asset.id)
                      }
                    >
                      Open in designer
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {mediaMode && ownerId && <SchedulePanel ownerId={ownerId} />}
        </>
      )}
    </section>
  );
}
