import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { scheduleLayoutTask } from './schedule-layout-task';

const frames = new Map<number, FrameRequestCallback>();
let next = 0;
beforeEach(() => {
  vi.useFakeTimers();
  frames.clear();
  next = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++next, callback);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('window', { setTimeout, clearTimeout });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('finishes on a normal frame and leaves no fallback timer', () => {
  const callback = vi.fn();
  scheduleLayoutTask(callback);
  frames.get(1)!(16);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('recovers without a frame and rejects its late delivery', () => {
  const callback = vi.fn();
  scheduleLayoutTask(callback);
  const delayed = frames.get(1)!;
  vi.advanceTimersByTime(100);
  expect(callback).toHaveBeenCalledTimes(1);
  delayed(5000);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('cancels both routes when the component unmounts or an intent is replaced', () => {
  const callback = vi.fn();
  const cancel = scheduleLayoutTask(callback);
  const delayed = frames.get(1)!;
  cancel();
  cancel();
  delayed(16);
  vi.runAllTimers();
  expect(callback).not.toHaveBeenCalled();
  expect(frames.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('allows a callback to schedule new work without cancelling its successor', () => {
  const nextCallback = vi.fn();
  scheduleLayoutTask(() => scheduleLayoutTask(nextCallback));
  vi.advanceTimersByTime(100);
  expect(nextCallback).not.toHaveBeenCalled();
  expect(frames.size).toBe(1);
  frames.get(2)!(120);
  expect(nextCallback).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('cleans both registrations before propagating a callback error', () => {
  scheduleLayoutTask(() => { throw new Error('callback sentinel'); });
  expect(() => frames.get(1)!(16)).toThrow('callback sentinel');
  expect(frames.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});
