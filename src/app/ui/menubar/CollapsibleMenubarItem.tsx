import './CollapsibleMenubarItem.css';
import { useState, useRef, ReactNode, useEffect } from 'react';
import { IconType } from 'react-icons';
import { PiX } from 'react-icons/pi';
import { COLLAPSIBLE_MENUBAR_ITEM_TRANSITION_DURATION_MS } from './MenubarConstants';
import { IconToggleButton } from '../icon-button/IconToggleButton';
import { useSmallScreen } from '../../utils/useSmallScreen';

interface CollapsibleMenubarItemProps {
  icon: IconType;
  children: ReactNode;
  /** stays in place while the children scroll */
  header?: ReactNode;
  onActiveChange?: (isActive: boolean) => void;
}

/** On a small screen a drawer takes the whole width, so only one is open at a time: closes that one. */
let closeOpenDrawer: (() => void) | undefined;

export const CollapsibleMenubarItem = ({
  children,
  header,
  icon: Icon,
  onActiveChange,
}: CollapsibleMenubarItemProps) => {
  const [active, setActive] = useState(false);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const smallScreen = useSmallScreen();

  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  useEffect(() => {
    if (!active || !smallScreen) return;

    closeOpenDrawer?.();
    const close = () => setActive(false);
    closeOpenDrawer = close;

    return () => {
      if (closeOpenDrawer === close) closeOpenDrawer = undefined;
    };
  }, [active, smallScreen]);

  useEffect(() => {
    if (!contentRef.current) return;

    const element = contentRef.current;

    if (smallScreen) {
      // as wide as the screen, by the style sheet
      element.style.width = '';
      element.style.removeProperty('--menu-item-content-width');
      setMeasuredWidth(null);
    } else if (active) {
      if (measuredWidth === null) {
        element.style.removeProperty('--menu-item-content-width');
        element.style.width = 'auto';
        element.style.position = 'absolute';
        element.style.visibility = 'hidden';

        const width = element.offsetWidth;
        setMeasuredWidth(width);

        element.style.position = '';
        element.style.visibility = '';
        element.style.setProperty('--menu-item-content-width', `${width}px`);
        element.style.width = '0px';

        requestAnimationFrame(() => {
          element.style.width = `${width}px`;
        });
      } else {
        element.style.width = `${measuredWidth}px`;
      }
    } else if (measuredWidth !== null) {
      element.style.width = '0px';

      setTimeout(() => {
        setMeasuredWidth(null);
      }, COLLAPSIBLE_MENUBAR_ITEM_TRANSITION_DURATION_MS);
    }
  }, [active, measuredWidth, smallScreen]);

  return (
    <div className="collapsible-menubar-item">
      <div ref={contentRef} className={`menu-item-content ${active ? '' : 'menu-item-content-hidden'}`}>
        {header && <div className="menu-item-content-header">{header}</div>}
        <div className="menu-item-content-wrapper">
          <div className="menu-item-content-body">{children}</div>
        </div>
      </div>
      <IconToggleButton activeIcon={PiX} inactiveIcon={Icon} isActive={active} onClick={() => setActive(b => !b)} />
    </div>
  );
};
