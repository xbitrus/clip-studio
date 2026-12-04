// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { clampCropPoint, cropGeometry, imageBox, CropFrame } from './crop-frame';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('maps the selected ratio to a source-relative crop and constrains the crop center', () => {
  const crop = cropGeometry(1920, 1080, '9:16');
  expect(crop.width).toBeCloseTo(0.31640625);
  expect(crop.height).toBe(1);
  expect(clampCropPoint({ x: 0, y: 0 }, crop)).toEqual({ x: crop.width / 2, y: 0.5 });
  expect(clampCropPoint({ x: 1, y: 1 }, crop)).toEqual({ x: 1 - crop.width / 2, y: 0.5 });
});
it('accounts for letterboxing when measuring displayed source pixels', () => {
  expect(imageBox({ left: 0, top: 0, width: 400, height: 400 }, 1920, 1080)).toEqual({
    left: 0,
    top: 87.5,
    width: 400,
    height: 225,
  });
});
it('provides keyboard movement and leaves the crop hidden for a full-frame fit', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 400,
    bottom: 225,
    width: 400,
    height: 225,
    toJSON() {},
  });
  const onChange = vi.fn();
  const view = render(
    <CropFrame
      sourceWidth={1920}
      sourceHeight={1080}
      ratio="9:16"
      focalPoint={{ x: 0.5, y: 0.5 }}
      onFocalPointChange={onChange}
      enabled
    >
      <video />
    </CropFrame>
  );
  fireEvent.keyDown(screen.getByRole('button', { name: /move crop frame/i }), {
    key: 'ArrowRight',
  });
  expect(onChange).toHaveBeenCalledWith({ x: 0.51, y: 0.5 });
  view.rerender(
    <CropFrame
      sourceWidth={1920}
      sourceHeight={1080}
      ratio="9:16"
      focalPoint={{ x: 0.5, y: 0.5 }}
      onFocalPointChange={onChange}
      enabled={false}
    >
      <video />
    </CropFrame>
  );
  expect(screen.queryByRole('button', { name: /move crop frame/i })).toBeNull();
});
it('tracks a pointer drag in source coordinates and commits its clamped position', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 400,
    bottom: 225,
    width: 400,
    height: 225,
    toJSON() {},
  });
  const original = window.PointerEvent;
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
  try {
    const onChange = vi.fn();
    render(
      <CropFrame
        sourceWidth={1920}
        sourceHeight={1080}
        ratio="9:16"
        focalPoint={{ x: 0.5, y: 0.5 }}
        onFocalPointChange={onChange}
        enabled
      >
        <video />
      </CropFrame>
    );
    const handle = screen.getByRole('button', { name: /move crop frame/i });
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 140, clientY: 110 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 140, clientY: 110 });
    expect(onChange).toHaveBeenCalledWith({ x: 0.6, y: 0.5 });
  } finally {
    Object.defineProperty(window, 'PointerEvent', { value: original, configurable: true });
  }
});
