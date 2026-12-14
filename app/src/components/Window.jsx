import { motion, useDragControls } from 'motion/react';

export default function Window({
  id,
  title,
  icon,
  rect,
  minimized,
  maximized,
  z,
  desktopRef,
  onFocus,
  onMinimize,
  onMaximize,
  bodyClass = '',
  children,
}) {
  const controls = useDragControls();

  if (minimized) return null;

  const titlebar = (
    <div
      className="window-titlebar"
      onPointerDown={(e) => {
        // Only the blue bar drags, never the window content.
        if (e.target.closest('.window-controls')) return;
        if (!maximized) controls.start(e);
      }}
      onDoubleClick={(e) => {
        if (e.target.closest('.window-controls')) return;
        onMaximize();
      }}
      title={maximized ? 'Double-click to restore' : 'Drag this blue bar to move the window'}
    >
      <span className="window-title">
        <span className="window-icon" aria-hidden="true">{icon}</span>
        <span className="window-title-text">{title}</span>
      </span>
      <div className="window-controls">
        <button
          type="button"
          className="win-btn"
          title="Minimize"
          aria-label="Minimize"
          onClick={(e) => { e.stopPropagation(); onMinimize(); }}
        >
          _
        </button>
        <button
          type="button"
          className="win-btn"
          title={maximized ? 'Restore' : 'Maximize'}
          aria-label={maximized ? 'Restore' : 'Maximize'}
          onClick={(e) => { e.stopPropagation(); onMaximize(); }}
        >
          {maximized ? '❐' : '□'}
        </button>
      </div>
    </div>
  );

  const body = (
    <div className={`window-body${bodyClass ? ` ${bodyClass}` : ''}`}>{children}</div>
  );

  if (maximized) {
    return (
      <div
        className="window is-maximized"
        style={{ zIndex: z }}
        onPointerDownCapture={() => onFocus()}
      >
        {titlebar}
        {body}
      </div>
    );
  }

  return (
    <motion.div
      className="window is-floating"
      style={{
        zIndex: z,
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
      }}
      drag
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      dragElastic={0.02}
      dragConstraints={desktopRef}
      onPointerDownCapture={() => onFocus()}
    >
      {titlebar}
      {body}
    </motion.div>
  );
}
