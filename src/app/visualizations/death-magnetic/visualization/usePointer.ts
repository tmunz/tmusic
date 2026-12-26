import { useEffect, useRef } from 'react';

/** The mouse, or a finger while it touches: its way from the middle of an element, and whether it is there. */
export const usePointer = (element: HTMLElement) => {
  const pointer = useRef({ x: 0, y: 0, over: false });
  useEffect(() => {
    const move = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      pointer.current = { x: clientX - left - width / 2, y: clientY - top - height / 2, over: true };
    };
    const leave = () => {
      pointer.current.over = false;
    };
    const lift = ({ pointerType }: PointerEvent) => {
      if (pointerType !== 'mouse') leave();
    };
    const { documentElement } = document;
    window.addEventListener('pointerdown', move);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointerdown', move);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      documentElement.removeEventListener('pointerleave', leave);
    };
  }, [element]);
  return pointer;
};
