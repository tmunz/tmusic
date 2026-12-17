import { act, renderHook } from '@testing-library/react';
import { useActivityToggle } from './useActivityToggle';

describe('useActivityToggle', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  const move = () => act(() => void window.dispatchEvent(new Event('mousemove')));

  it('hides when there has been no activity for the time given', () => {
    const { result } = renderHook(() => useActivityToggle(true, true, 3000));

    pass(2900);
    expect(result.current).toBe(true);
    pass(200);
    expect(result.current).toBe(false);
  });

  it('still hides on time when it is rendered again in the meantime', () => {
    const { result, rerender } = renderHook(() => useActivityToggle(true, true, 3000));

    pass(1000);
    rerender();
    pass(1000);
    rerender();
    pass(1100);

    expect(result.current).toBe(false);
  });

  it('still hides when the events are given as a new list with every rendering', () => {
    const { result, rerender } = renderHook(() => useActivityToggle(true, true, 3000, ['mousemove']));

    pass(1000);
    rerender();
    pass(2100);

    expect(result.current).toBe(false);
  });

  it('shows again on activity, and counts from there', () => {
    const { result } = renderHook(() => useActivityToggle(true, true, 3000));
    pass(3100);
    expect(result.current).toBe(false);

    // activity in quick succession counts once, so let some time pass since the hook was set up
    move();
    expect(result.current).toBe(true);
    pass(2900);
    expect(result.current).toBe(true);
    pass(200);
    expect(result.current).toBe(false);
  });

  it('stays visible as long as it must not hide, and hides after the time given once it may', () => {
    const { result, rerender } = renderHook(({ shouldHide }) => useActivityToggle(true, shouldHide, 3000), {
      initialProps: { shouldHide: false },
    });
    pass(10000);
    expect(result.current).toBe(true);

    rerender({ shouldHide: true });
    pass(2900);
    expect(result.current).toBe(true);
    pass(200);
    expect(result.current).toBe(false);
  });

  it('does nothing any more once the component is gone', () => {
    const { result, unmount } = renderHook(() => useActivityToggle(true, true, 3000));

    unmount();
    pass(5000);
    move();

    expect(result.current).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });
});
