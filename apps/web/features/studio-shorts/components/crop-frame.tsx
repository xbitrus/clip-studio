'use client';

import { Move } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { getDimensions, type AspectRatio } from '@/features/video/lib/aspect-ratios';
import './crop-frame.css';

export type CropPoint = { x: number; y: number };
type Box = { left: number; top: number; width: number; height: number };

/** Source coordinates for the largest possible fill crop at the chosen aspect ratio. */
export function cropGeometry(sourceWidth: number, sourceHeight: number, ratio: AspectRatio) {
  const target = getDimensions(ratio);
  const targetRatio = target.width / target.height;
  const sourceRatio = sourceWidth / sourceHeight;
  return sourceRatio > targetRatio
    ? { width: targetRatio / sourceRatio, height: 1 }
    : { width: 1, height: sourceRatio / targetRatio };
}

export function clampCropPoint(
  point: CropPoint,
  crop: { width: number; height: number }
): CropPoint {
  return {
    x: Math.max(
      crop.width / 2,
      Math.min(1 - crop.width / 2, Number.isFinite(point.x) ? point.x : 0.5)
    ),
    y: Math.max(
      crop.height / 2,
      Math.min(1 - crop.height / 2, Number.isFinite(point.y) ? point.y : 0.5)
    ),
  };
}

/** Position of the actual image inside an object-fit: contain video element. */
export function imageBox(box: Box, sourceWidth: number, sourceHeight: number): Box {
  const scale = Math.min(box.width / sourceWidth, box.height / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  };
}

type CropFrameProps = {
  sourceWidth?: number;
  sourceHeight?: number;
  ratio: AspectRatio;
  focalPoint: CropPoint;
  onFocalPointChange: (point: CropPoint) => void;
  enabled: boolean;
  children: ReactNode;
};

/** Directly tracks the handle while keeping native video controls usable. */
export function CropFrame({
  sourceWidth,
  sourceHeight,
  ratio,
  focalPoint,
  onFocalPointChange,
  enabled,
  children,
}: CropFrameProps) {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    point: CropPoint;
    current: CropPoint;
  } | null>(null);
  const [measurement, setMeasurement] = useState<{ box: Box; width: number; height: number }>();
  useEffect(() => {
    const root = stage.current;
    const video = root?.querySelector('video');
    if (!root || !video) return;
    const measure = () => {
      const outer = root.getBoundingClientRect();
      const view = video.getBoundingClientRect();
      const width = video.videoWidth || sourceWidth || 0;
      const height = video.videoHeight || sourceHeight || 0;
      if (!width || !height || !view.width || !view.height) {
        setMeasurement(undefined);
        return;
      }
      setMeasurement({
        box: imageBox(
          {
            left: view.left - outer.left,
            top: view.top - outer.top,
            width: view.width,
            height: view.height,
          },
          width,
          height
        ),
        width,
        height,
      });
    };
    measure();
    video.addEventListener('loadedmetadata', measure);
    video.addEventListener('resize', measure);
    window.addEventListener('resize', measure);
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(video);
    return () => {
      video.removeEventListener('loadedmetadata', measure);
      video.removeEventListener('resize', measure);
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [sourceWidth, sourceHeight, children]);

  const crop = measurement ? cropGeometry(measurement.width, measurement.height, ratio) : undefined;
  const movable = !!crop && (crop.width < 0.9999 || crop.height < 0.9999);
  const point = crop ? clampCropPoint(focalPoint, crop) : { x: 0.5, y: 0.5 };
  const position = (next: CropPoint) => {
    if (!crop || !measurement) return { x: 0, y: 0 };
    return {
      x: (next.x - crop.width / 2) * measurement.box.width,
      y: (next.y - crop.height / 2) * measurement.box.height,
    };
  };
  const base = position(point);
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId || !measurement || !crop) return;
    const next = clampCropPoint(
      {
        x: current.point.x + (event.clientX - current.x) / measurement.box.width,
        y: current.point.y + (event.clientY - current.y) / measurement.box.height,
      },
      crop
    );
    current.current = next;
    const loc = position(next);
    if (frame.current) frame.current.style.transform = `translate(${loc.x}px, ${loc.y}px)`;
  };
  const finish = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    const next = cancelled ? current.point : current.current;
    const loc = position(next);
    if (frame.current) frame.current.style.transform = `translate(${loc.x}px, ${loc.y}px)`;
    if (!cancelled) onFocalPointChange(next);
  };
  const keyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!crop) return;
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.01;
    onFocalPointChange(
      clampCropPoint({ x: point.x + direction[0]! * step, y: point.y + direction[1]! * step }, crop)
    );
  };
  return (
    <>
      <div className="clipper-crop-stage" ref={stage}>
        {children}
        {enabled && crop && measurement && (
          <div
            className="clipper-crop-mask"
            style={{
              left: measurement.box.left,
              top: measurement.box.top,
              width: measurement.box.width,
              height: measurement.box.height,
            }}
          >
            <div
              ref={frame}
              className="clipper-crop-frame"
              style={{
                width: crop.width * measurement.box.width,
                height: crop.height * measurement.box.height,
                transform: `translate(${base.x}px, ${base.y}px)`,
              }}
            >
              <span className="clipper-crop-label" aria-hidden="true">
                {ratio}
              </span>
              {movable && (
                <button
                  type="button"
                  className="clipper-crop-handle"
                  aria-label="Move crop frame. Use arrow keys to adjust."
                  onKeyDown={keyDown}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    drag.current = {
                      pointerId: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                      point,
                      current: point,
                    };
                  }}
                  onPointerMove={move}
                  onPointerUp={(event) => finish(event)}
                  onPointerCancel={(event) => finish(event, true)}
                  onLostPointerCapture={(event) => finish(event, true)}
                >
                  <Move size={19} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {enabled && (
        <p className="clipper-crop-instruction">
          {!measurement
            ? 'Loading framing preview…'
            : movable
              ? 'Drag the handle to choose the visible area. Use the arrow keys for precise adjustments.'
              : 'This format shows the entire source video.'}
        </p>
      )}
    </>
  );
}
