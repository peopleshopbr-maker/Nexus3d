/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';

interface BlenderTooltipProps {
  label: string;
  pythonCmd?: string;
  enabled: boolean;
  showPython: boolean;
  showDeveloper: boolean;
  children: React.ReactNode;
}

export const BlenderTooltip: React.FC<BlenderTooltipProps> = ({
  label,
  pythonCmd,
  enabled,
  showPython,
  showDeveloper,
  children,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => enabled && setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      {children}
      {enabled && visible && (
        <div className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 w-max max-w-[240px] px-2.5 py-1.5 rounded-lg bg-[#0C0C0D]/95 border border-[#414141] shadow-xl text-[11px] text-[#F2F2F2] leading-snug">
          <div>{label}</div>
          {(showPython || showDeveloper) && pythonCmd && (
            <div className="mt-1 pt-1 border-t border-[#414141]/40 font-mono text-[10px] text-[#6B8EFF]">
              Python: {pythonCmd}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
